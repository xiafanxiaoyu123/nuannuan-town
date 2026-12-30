import { CHAPTER_SCENES, chapterVoice, chapterChoices } from './story-chapter-scenes.js';
import { MAIN_TUTORIAL_ARC, BRANCH_CHRONICLES_ARC, buildResidentRequestGalScene } from './story-galgame-longform-quests.js';
export { buildResidentRequestGalScene };
// 暖暖小镇 · Galgame 长篇四幕剧扩充与居民委托剧场演出剧本
// 将全部 18 条故事线（74 章）扩充为 24~29 句/章的完整四幕剧（起·承·转·合），每章配备 3 处三选一分支抉择；
// 并为全部 26 项居民日常委托（REQS）提供可交互的 Galgame 接取与交付演出。

// ——— 场景氛围序曲库（第一幕·起：按场景与章节阶段呈现不同晨昏光影与器物细节）———
const SCENE_ACT1_OPENERS = {
  bakery: [
    [
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（推开烘焙屋木门的瞬间，带着松木柴火味与甜麦香的热浪迎面扑来，铜铃在门楣上清脆地晃了两下。）' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '吸溜——！这个湿度和焦糖化程度，绝对是刚出炉不到五分钟的黄油点心！我的鼻子从不骗人！' },
      { speaker: 'man', side: 'left', pose: 'shy', text: '呀，你们来得正好！我刚把炉膛里的余烬拨平，烤盘边缘那圈最脆的奶酥还没来得及收进玻璃柜呢。' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '每次路过樱花巷，只要闻到这股暖烘烘的麦香，原本匆忙的脚步就会不自觉地慢下来。' },
    ],
    [
      { speaker: 'man', side: 'left', pose: 'think', text: '（小满正踮着脚擦拭黑板菜单，围裙口袋里露出半截写满克数与发酵时间的牛皮纸笔记本。）' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '小满，你的笔记本都快翻成蓬松的千层酥啦，上面贴了好多不同颜色的便签条。' },
      { speaker: 'man', side: 'left', pose: 'shy', text: '嘿嘿，红色便签是偏甜的口味，绿色是被提醒减糖的配方，蓝色是给夜归人留热面包的备忘。' },
      { speaker: 'momo', side: 'right', pose: 'happy', text: '那有没有金色便签是专门写着“大喵特供双倍肉松卷”的？' },
    ],
    [
      { speaker: 'nikki', side: 'right', pose: 'think', text: '（午后的阳光透过烘焙屋的格子窗，在撒了薄薄面粉的橡木长桌上投下温暖的菱形光斑。）' },
      { speaker: 'man', side: 'left', pose: 'idle', text: '以前我总觉得揉面是一道枯燥的工序，直到来到这座花愿镇，才发现面团在手心里是有呼吸的。' },
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '因为揉进面团里的不只是水、酵母和黄油，还有小满惦记着大家胃口的心意呀。' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '没错！心意越足，面包膨胀得越高！' },
    ],
  ],
  cafe: [
    [
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（甜心咖啡屋的磨豆机正发出醇厚的嗡鸣，空气中弥漫着深烘咖啡豆与热牛奶交融的丝滑香气。）' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '每次坐进咖啡屋靠窗的卡座，我都觉得自己像一只正在享受下午茶的贵族大喵！' },
      { speaker: 'man', side: 'left', pose: 'happy', text: '欢迎光临！今天奶泡打得格外绵密，我正试着在拿铁表面拉出千纸鹤和奇想星的图案呢。' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '看着窗外人来人往的街角，手心里捧着一杯温热的咖啡，这大概就是花愿镇最惬意的午后了。' },
    ],
    [
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '（吧台上的虹吸壶咕嘟咕嘟地冒着细密的气泡，琥珀色的茶汤在玻璃球里映出温暖的灯影。）' },
      { speaker: 'man', side: 'left', pose: 'think', text: '咖啡屋不仅是用餐的地方，更是街坊们歇脚的驿站。谁今天累了、谁今天有喜事，看他们点单时的神情就能猜个八九不离十。' },
      { speaker: 'momo', side: 'right', pose: 'happy', text: '那看我现在的神情，小满猜出我想吃什么了吗？' },
      { speaker: 'man', side: 'left', pose: 'cheer', text: '噗嗤，大喵的脸上明明白白写着“草莓奶油华夫饼加双球香草冰淇淋”呀！' },
    ],
  ],
  farm: [
    [
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（踏进晴风后院菜园，刚翻过的黑土地散发着湿润的芬芳，田垄间的绿苗在海风中整齐地舒展叶片。）' },
      { speaker: 'he', side: 'left', pose: 'idle', text: '来得正好，清晨的露水还没完全晒干，这时候看一眼叶片的挺拔程度，就知道这茬作物的根扎得稳不稳。' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '哇，那边的奶油草莓和樱桃萝卜红彤彤的，看着就让人食指大动！' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '一分耕耘一分收获，亲手播下的种子长成沉甸甸的果实时，那种踏实的成就感真是无可替代。' },
    ],
    [
      { speaker: 'he', side: 'left', pose: 'think', text: '（青禾半蹲在田埂边，正用草绳将几株向日葵的茎秆轻轻固定在竹架上，免得被晚上的海风吹歪。）' },
      { speaker: 'nikki', side: 'right', pose: 'think', text: '原来除了浇水和施肥，还要顺着风向给高秆作物搭支架，种地里面的学问比想象中深得多呢。' },
      { speaker: 'he', side: 'left', pose: 'happy', text: '庄稼跟人一样，顺着它的性子托一把，它就能迎着太阳长出最饱满的花盘。' },
      { speaker: 'momo', side: 'right', pose: 'happy', text: '等向日葵熟了，我要第一个申请帮青禾品鉴葵花籽的香脆度！' },
    ],
  ],
  flower: [
    [
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（掀开温室玻璃房的麻布门帘，混着青草汁液、湿润泥土与微甜花粉的气息顿时包裹了全身。）' },
      { speaker: 'momo', side: 'right', pose: 'think', text: '花语小筑的温室简直像一座会呼吸的彩色迷宫，连温度都比外面的海风暖上半度！' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '你看那些花瓣尖上挂着的水珠，每一颗都在折射着海湾澄澈的天光，像天然的宝石胸针一样。' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '深呼吸一口，感觉连打喷嚏都会飘出玫瑰花瓣来！' },
    ],
    [
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '（微风吹过温室顶棚的通风窗，风铃草与盛开的郁金香轻轻摇晃，发出沙沙的絮语。）' },
      { speaker: 'momo', side: 'right', pose: 'happy', text: '有花看还有花草茶喝，难怪大家心情浮躁的时候都爱往花语小筑跑！' },
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '每一束被精心包扎好的鲜花背后，都藏着一份想要传递给某人的温柔心意呢。' },
      { speaker: 'momo', side: 'right', pose: 'think', text: '不知道今天这束最漂亮的花，会成为哪段故事的开场白呢？' },
    ],
  ],
  tailor: [
    [
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（踏入星梦裁缝铺，黄铜熨斗蒸腾出的微温水汽与丝绸、亚麻交织的织物馨香静静流淌在空气里。）' },
      { speaker: 'momo', side: 'right', pose: 'think', text: '每次看到满墙五彩斑斓的丝线轴和蕾丝花边，我就知道暖暖的搭配师之魂又要熊熊燃烧了！' },
      { speaker: 'nikki', side: 'right', pose: 'shy', text: '因为每一匹布料在裁剪之前都拥有无限可能呀，光是看着画板上的草图变成实物的过程就让人着迷。' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '只要别顺手拿我的斗篷去试新缝纫机的锁边针脚就行！' },
    ],
    [
      { speaker: 'nikki', side: 'right', pose: 'think', text: '（胡桃木裁床上整齐地码放着骨制划粉、银剪刀与软尺，几枚珠针在台灯下闪烁着细碎的银光。）' },
      { speaker: 'momo', side: 'right', pose: 'happy', text: '听这哒哒哒的缝纫机踩踏声，简直比八音盒还要有节奏感！' },
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '在花愿镇，制衣从来不只是遮风挡雨的手艺，更是把美好的愿望一针一线缝进生活里的魔法。' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '说得好！今天咱们也来见证一件充满故事感的新作品诞生吧！' },
    ],
  ],
  dock: [
    [
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '（悠然钓场的木栈桥在潮水拍击下发出沉稳的吱呀声，远处的海鸥掠过波光粼粼的水面。）' },
      { speaker: 'shi', side: 'left', pose: 'idle', text: '……嘘。脚步放轻。栈桥第三根木桩底下的水影刚动了一下。' },
      { speaker: 'momo', side: 'right', pose: 'think', text: '（压低声音捂住嘴）我不出声！连胡须都不敢抖一下！' },
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（轻轻在木桶旁蹲下）水面上的涟漪一圈圈荡开，连吹过来的海风都带着微咸的清凉感。' },
    ],
    [
      { speaker: 'shi', side: 'left', pose: 'think', text: '（石头熟练地调校着黄金抓钩的钟摆轴承与绞盘钢索，被海风吹得微糙的手指动作却细致得惊人。）' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '每次来钓场都能看到石头校准抓钩的摆动配重，原来这也是根据水深和暗流缓急调整的吗？' },
      { speaker: 'shi', side: 'left', pose: 'idle', text: '嗯。涨潮水急加重锤，平潮水清调轻摆。看水，其实就是在看天。' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '听起来像是某种深奥的海洋哲学！虽然我只关心桶里的鱼够不够炖一锅鲜汤！' },
    ],
  ],
  star: [
    [
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（登上后山观星高坡，远离了街市的喧嚣，头顶是倾泻而下的璀璨星河，脚下是温柔起伏的夜海。）' },
      { speaker: 'momo', side: 'right', pose: 'happy', text: '哇……这里的星星离得好近，感觉伸爪子就能从天幕上摘下一颗奇想星来！' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '夜风吹过草坡的声音像一首安静的夜曲，怪不得大家心里藏着秘密的时候，都喜欢来这里看星星。' },
      { speaker: 'momo', side: 'right', pose: 'think', text: '嘘，你看星光底下，我们的朋友已经在那儿等我们了。' },
    ],
  ],
  crane: [
    [
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（千纸鹤起降坪上微风猎猎，巨大的彩色纸翼在阳光下舒展折角，仿佛随时准备乘着上升气流翱翔天际。）' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '每次看到广场上那些折好的愿望纸鹤，我都觉得它们下一秒就要带着大家的愿望飞回千愿巨树去了！' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '每一道折痕都必须对称、坚韧，才能在海风中保持平衡。纸鹤虽轻，承载的心愿却比金子还要珍贵。' },
      { speaker: 'momo', side: 'right', pose: 'happy', text: '走吧暖暖，去看看今天起降坪上又有什么新的心愿即将启航！' },
    ],
  ],
  plaza: [
    [
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '（星光喷泉广场的彩旗在海风中猎猎作响，水池泛起粼粼金光，石板路上处处透着花愿镇的蓬勃生机。）' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '左边是甜心咖啡屋的香气，右边是花语小筑的芬芳，站在广场正中间简直是双倍的幸福暴击！' },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '刚来海湾的时候，这里还有不少空置的铺面；现在放眼望去，每一扇橱窗都被大家点缀得闪闪发光。' },
      { speaker: 'momo', side: 'right', pose: 'happy', text: '因为这里不仅有漂亮的风景，更有把彼此放在心上的好街坊呀！' },
    ],
    [
      { speaker: 'nikki', side: 'right', pose: 'idle', text: '（喷泉的水花在阳光下折射出小小的一弯彩虹，几只白鸽落在广场长椅旁，悠闲地啄食着面包屑。）' },
      { speaker: 'momo', side: 'right', pose: 'think', text: '每次在广场喷泉边散步，都能偶遇正忙着各自心事的伙伴们，今天也不例外呢！' },
      { speaker: 'nikki', side: 'right', pose: 'happy', text: '是呀，喷泉就像小镇跳动的心脏，所有的故事都在这里交汇，又从这里传向远方。' },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: '快看那边，咱们这就过去打个招呼吧！' },
    ],
  ],
};
SCENE_ACT1_OPENERS.greenhouse = SCENE_ACT1_OPENERS.flower;
SCENE_ACT1_OPENERS.fountain = SCENE_ACT1_OPENERS.plaza;
SCENE_ACT1_OPENERS.candy = SCENE_ACT1_OPENERS.tailor;
SCENE_ACT1_OPENERS.tower = SCENE_ACT1_OPENERS.star;
SCENE_ACT1_OPENERS.home = SCENE_ACT1_OPENERS.farm;

// ——— 角色深层心结与关系互动剧场（第二幕·承：含第 1 处三选一互动抉择）———
const LEAD_ACT2_DEEPENING = {
  man: [
    {
      lines: [
        { speaker: 'man', side: 'left', pose: 'think', text: '其实我以前在老城区当学徒时，最害怕听见傍晚六点的报时钟声。只要钟声一响，没人买走的面包就会被倒进冷冰冰的铁桶。' },
        { speaker: 'nikki', side: 'right', pose: 'think', text: '明明是凌晨四点半就起来用心揉制的面团，如果没人品尝就被丢弃，换作是谁都会心疼的。' },
        { speaker: 'man', side: 'left', pose: 'shy', text: '所以我刚接手海湾这间烘焙屋时，常常做一个梦——梦见橱窗外一个人也没有，炉火渐渐冷掉，连我自己也变得多余了。' },
        { speaker: 'momo', side: 'right', pose: 'cheer', text: '怎么可能没人！光是我大喵一个人就能包揽半柜子的酥皮点心！而且你看，大家都很惦记你的手艺呢！' },
      ],
      choicePrompt: '小满摩挲着围裙上的面粉印，轻声问起你对烘焙屋的印象，你会怎么回应她？',
      choices: [
        {
          label: '「小满的炉火是整条樱花巷最早亮起的晨星，大家都靠这口甜香开启新的一天呢。」',
          reply: '晨星吗……嘿嘿，被暖暖这么一夸，我觉得明天凌晨四点揉面的时候都能多使出三分力气！',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「别给自己太大压力，偶尔卖不完的点心，我们一起做成烤面包干分给大家吧！」',
          reply: '对呀！烤成香脆的黄油面包丁，还能配上一锅蔬菜汤、一碗鲜鱼汤，一点都不会浪费！',
          replyPose: 'happy',
        },
        {
          label: '「以后无论多晚打烊，我和大喵都会来陪你吹灭最后一盏橱窗灯。」',
          reply: '呜……有你们这句话，我再也不怕听见打烊的钟声了。拉钩哦！',
          replyPose: 'shy',
          heartBonus: true,
        },
      ],
    },
    {
      lines: [
        { speaker: 'man', side: 'left', pose: 'idle', text: '你们知道吗？其实小镇里每个人的口味，我都悄悄记在配方本的夹页里了。' },
        { speaker: 'man', side: 'left', pose: 'happy', text: '青禾干完农活手指容易发凉，给他留的司康要多加干姜碎；阿絮怕弄脏布料，给她装袋的千层酥我都会提前切成一口大小。' },
        { speaker: 'nikki', side: 'right', pose: 'happy', text: '难怪每次看大家拎着烘焙屋的纸袋走出来，脸上都带着被妥帖照顾到的温柔笑意。' },
        { speaker: 'momo', side: 'right', pose: 'think', text: '那石头和小桃呢？他们俩的口味肯定完全不一样吧？' },
        { speaker: 'man', side: 'left', pose: 'cheer', text: '石头嘴上说不爱吃甜，其实最喜欢撒了粗海盐的焦糖硬欧包边角；小桃则只要看到蝴蝶结造型的草莓丹麦酥就会开心一整天！' },
      ],
      choicePrompt: '听着小满如数家珍地说着邻里们的口味，你决定：',
      choices: [
        {
          label: '「我们也给小满建一页专属档案吧！把小满自己最爱吃的口味记在第一页。」',
          reply: '诶？我自己的口味吗……我平时光顾着试烤盘温度了，还真没想过专门给自己做一份呢！好期待！',
          replyPose: 'shy',
          heartBonus: true,
        },
        {
          label: '「这种把每个人的小习惯都放在心上的能力，比任何秘方都更珍贵。」',
          reply: '因为是大家先接纳了笨手笨脚的我呀，我也想用烤箱里的温度回报每一份善意。',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「下次再研发邻里特供新品，记得叫上我和大喵当你的第一轮试吃官！」',
          reply: '一言为定！大喵负责测试酥脆度，暖暖负责把关颜值和香气！',
          replyPose: 'happy',
        },
      ],
    },
  ],
  he: [
    {
      lines: [
        { speaker: 'he', side: 'left', pose: 'think', text: '其实在来海湾之前，我也走过弯路。那时候为了赶城里花展的订单，我听信花商的话，给母株用了高浓度的催花营养液。' },
        { speaker: 'nikki', side: 'right', pose: 'think', text: '……结果那些花虽然一夜之间全开了，根系却承受不住透支，对吗？' },
        { speaker: 'he', side: 'left', pose: 'shy', text: '嗯。花展结束的第三天，整片花圃的叶子全枯了。我抱着最后一截还没彻底坏死的根茎坐在雨里哭了一整晚，发誓再也不做违背时令的事。' },
        { speaker: 'momo', side: 'right', pose: 'think', text: '难怪青禾现在哪怕订单再急，也绝不肯拔苗助长，原来心里藏着这样一段往事……' },
      ],
      choicePrompt: '青禾低头看着掌心那道浅浅的旧茧，声音有些低沉，你会如何宽慰他？',
      choices: [
        {
          label: '「正因为你淋过那场后悔的雨，现在海湾的每一朵花才能拥有最健康的根系呀。」',
          reply: '……你说得对。现在这片温室里的母株，就是当年救活的那一截根茎繁衍出来的。它们原谅我了，我也该放下包袱了。',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「慢一点也没关系，真正懂花的人，都愿意陪你一起等待花期到来。」',
          reply: '哈哈，每次听暖暖说话，心里那些拧巴的死结就像被春风吹开了一样舒坦。',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「以后要是再遇到催单的急客，就让我和大喵去花语小筑帮你跟客人解释！」',
          reply: '有你们俩帮腔，我可就省心多啦！来，这盆刚分株的迷迭香送你们镇宅！',
          replyPose: 'happy',
        },
      ],
    },
    {
      lines: [
        { speaker: 'he', side: 'left', pose: 'idle', text: '别看我现在整天板着脸催大家按时浇水，其实我最羡慕你们搭配师能把花朵的色彩穿在身上。' },
        { speaker: 'nikki', side: 'right', pose: 'happy', text: '其实植物和衣裳是相通的呀！青禾培育的郁金香和向日葵，本身就是大自然最灵动的配色灵感卡。' },
        { speaker: 'he', side: 'left', pose: 'happy', text: '阿絮前阵子也这么说。她来我这儿讨干枯的玫瑰花瓣和茜草根回去熬植物染剂，染出来的纱巾连一点化学刺鼻味都没有。' },
        { speaker: 'momo', side: 'right', pose: 'cheer', text: '花农种花、烘焙师做花茶酥、裁缝做草木染，咱们小镇简直是一条完美闭环的田园童话链！' },
      ],
      choicePrompt: '青禾拿起一束刚修剪下来的洋甘菊递到你面前，询问你的建议：',
      choices: [
        {
          label: '「不如我们在温室角落设一个『四季植物标本与色卡架』，让每个来买花的人都能找到穿搭灵感！」',
          reply: '这个点子妙啊！既不糟蹋修剪下来的枝叶，又能让花草换一种方式陪着大家！',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「把这束洋甘菊分一半晒干送给店里的学徒和钓场的守灯人吧，夜里泡茶最能安神驱寒了。」',
          reply: '哈哈，你真是说到我心坎里去了，我原本就多剪了三枝留给他们呢！',
          replyPose: 'happy',
        },
        {
          label: '「我想请青禾教我辨认不同节气的叶片光泽，这样搭配清新风服饰时一定更有生命力。」',
          reply: '包在我身上！只要你不嫌泥巴脏手，这温室里的门道我全教给你！',
          replyPose: 'cheer',
          heartBonus: true,
        },
      ],
    },
  ],
  xu: [
    {
      lines: [
        { speaker: 'xu', side: 'left', pose: 'think', text: '以前在花愿镇天鹅亭做幕后学徒的时候，我每天经手几十件昂贵的礼服，却连穿衣人的脸都见不到一面。' },
        { speaker: 'nikki', side: 'right', pose: 'think', text: '只是按照冷冰冰的尺码表在流水线上缝制，时间久了，会不会觉得针线也失去了温度？' },
        { speaker: 'xu', side: 'left', pose: 'shy', text: '是啊。那时候我总在想，如果一件裙子只为了在宴会上争奇斗艳半小时就被束之高阁，那裁缝倾注的心血未免太寂寞了。' },
        { speaker: 'xu', side: 'left', pose: 'happy', text: '直到来到花愿镇，看到有人穿着耐脏的棉布围裙在炉前微笑，看到小姑娘为了攒钱买一条泡泡裙每天认真记账，我才重新找回了握针的初心。' },
      ],
      choicePrompt: '阿絮轻轻抚过裁床上的银剪刀，目光温柔地望向你：',
      choices: [
        {
          label: '「真正动人的高定，从来不是昂贵的标价，而是像阿絮这样读懂穿衣人悲喜的心意。」',
          reply: '听到同为搭配师的你这么说，我当年悄悄离开天鹅亭时的那点迷茫，终于彻底烟消云散了。',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「那我们一起为海湾的每一位居民设计一套专属的『日常礼赞服』吧！」',
          reply: '日常礼赞服……多美的名字！哪怕是种花、钓鱼、揉面，也值得穿得体面又舒心！',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「以后裁缝铺无论接下多复杂的改衣心愿，我都会来帮阿絮一起踩缝纫机！」',
          reply: '有暖暖这双巧手相助，我们的星梦裁缝铺可就真的成能缝补万千星梦的地方了。',
          replyPose: 'cheer',
        },
      ],
    },
    {
      lines: [
        { speaker: 'xu', side: 'left', pose: 'idle', text: '你看这枚装在丝绒盒里的珍珠母贝纽扣，其实是石头上周从沉船湾底捞上来送给我的。' },
        { speaker: 'nikki', side: 'right', pose: 'happy', text: '经过海水的常年冲刷，表面反而磨出了一层温润如月光的虹彩呢！' },
        { speaker: 'xu', side: 'left', pose: 'happy', text: '是啊。我替他修补防风斗篷的暗扣，他替我寻找海湾独有的天然辅料。在小镇里，每一份手艺都能找到读懂它的另一半。' },
        { speaker: 'momo', side: 'right', pose: 'cheer', text: '这就是传说中的高山流水遇知音——裁缝与钓客版！' },
      ],
      choicePrompt: '阿絮打算将这枚珍珠母贝纽扣用在最新的一件设计上，她征求你的意见：',
      choices: [
        {
          label: '「把它缝在领口正中央作为定海星扣吧，既有典雅的气韵，又藏着海湾的祝福！」',
          reply: '领口定海星扣……既点亮了整件衣裳的视觉重心，又寓意平安归航，太棒了！',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「搭配天然草木染的雾海蓝丝带做成可拆卸胸针，这样大家都能轮流佩戴！」',
          reply: '可拆卸胸针的设计既实用又灵巧，不愧是最懂穿搭巧思的暖暖！',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「用金粉线在纽扣周围绣一圈海浪暗纹，让细节经得起最挑剔的审视！」',
          reply: '暗纹藏锋，正合我意！我们这就把绣架支起来试试针法！',
          replyPose: 'cheer',
        },
      ],
    },
  ],
  shi: [
    {
      lines: [
        { speaker: 'shi', side: 'left', pose: 'think', text: '……以前跑远洋商船的时候，我见过两天两夜不散的黑雾。那时候只要心一乱、舵偏半寸，整条船都会撞上暗礁。' },
        { speaker: 'nikki', side: 'right', pose: 'think', text: '原来石头哥以前是雾海上的领航员……难怪无论海湾起多大的风浪，你坐在栈桥边总是稳如泰山。' },
        { speaker: 'shi', side: 'left', pose: 'idle', text: '不是不怕。是知道慌也没用。掌抓钩跟扶船舵是一个理——水底下的暗流越急，手腕越要松弛有度。' },
        { speaker: 'momo', side: 'right', pose: 'think', text: '哇……我以前还以为石头只是单纯喜欢发呆，原来每一钩都是在修炼定力啊！' },
      ],
      choicePrompt: '石头从怀里摸出一枚被海水磨去棱角的旧黄铜罗盘，低声问你：',
      choices: [
        {
          label: '「现在的你虽然不再掌舵远航，却成了整座花愿镇最安心的定海神针。」',
          reply: '……定海神针谈不上。不过只要我还在这座码头守着，就不会让任何人掉进风浪里。',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「如果哪天想念大海深处的风景了，我们坐海风工坊岛的小船陪你一起出海看看！」',
          reply: '……好。等风向转南、潮水最平的那天，我带你们去看外海真正的荧光鱼群。',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「能教教我怎么在金爪摆动、鱼群乱窜时保持心态平稳吗？我放钩总是太心急。」',
          reply: '不难。下次你掌钩的时候，先听三次海浪拍木桩的声音，算准游鱼节拍再放钩。',
          replyPose: 'idle',
        },
      ],
    },
    {
      lines: [
        { speaker: 'shi', side: 'left', pose: 'idle', text: '看到栈桥尽头那盏防风马灯了吗？每天入夜前我都会往里添满鲸油。' },
        { speaker: 'nikki', side: 'right', pose: 'idle', text: '是因为夜钓需要照明，还是为了给夜间经过海湾的船只指路呢？' },
        { speaker: 'shi', side: 'left', pose: 'think', text: '都有。而且七弦和小桃有时候晚上在广场流连忘返，看见码头这盏灯亮着，他们就知道该往家的方向走了。' },
        { speaker: 'momo', side: 'right', pose: 'happy', text: '石头哥简直是咱们小镇的隐形守护神，连这种小事都默默替大家操心着！' },
      ],
      choicePrompt: '海风轻轻吹晃着马灯的火苗，你会对石头说什么？',
      choices: [
        {
          label: '「那我们给灯罩贴上一圈反光贝母片吧，让这束守护的光传得更远、更暖！」',
          reply: '……好主意。贝母耐盐雾，贴在灯罩内侧能把光聚成一道暖束。',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「守灯的人也需要被照顾，下次夜钓前我把现烤的热姜茶给你送过来。」',
          reply: '……嗯。你们的心意，我记下了。',
          replyPose: 'shy',
          heartBonus: true,
        },
        {
          label: '「怪不得大家都说只要看见悠然钓场的灯，心里就一点都不慌了。」',
          reply: '力所能及的小事罢了。有你们常来码头说话，这儿也没以前那么冷清了。',
          replyPose: 'idle',
        },
      ],
    },
  ],
  nuo: [
    {
      lines: [
        { speaker: 'nuo', side: 'left', pose: 'shy', text: '暖暖姐姐，其实我以前在学校里是个特别没有存在感的小孩……说话声音小，跑步也慢，连做手工都会把胶水涂得满手都是。' },
        { speaker: 'nikki', side: 'right', pose: 'idle', text: '怎么会呢？在小桃的手账本里，无论是色彩搭配还是人物神态的速写，都灵动得让人移不开眼呀。' },
        { speaker: 'nuo', side: 'left', pose: 'think', text: '那是……因为我第一次在杂志上看到暖暖穿着奇想套装穿过风车的照片时，心里突然亮起了一束光。我想，如果我也能努力记录美好的事物，是不是有一天也能变得像你一样闪耀？' },
        { speaker: 'momo', side: 'right', pose: 'cheer', text: '小桃现在就已经超级闪耀啦！全小镇谁不知道你是咱们海湾的头号情报员兼灵感小画家！' },
      ],
      choicePrompt: '小桃紧紧抱着怀里的剪报本，有些紧张又满怀憧憬地看着你，你会对她说：',
      choices: [
        {
          label: '「小桃不需要变成第二个我呀，认真记录小镇点滴的小桃，本身就是独一无二的光！」',
          reply: '独一无二的光……呜，我要把这句话用金色的星星笔抄在手账扉页上，一辈子都不忘！',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「等你的剪报本画满一百页，我们在广场办一场『小桃眼中的暖暖小镇』画展吧！」',
          reply: '真的可以吗？！那我要把镇上的大家都画进大合照里！',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「来，今天我教你一套超好学的蝴蝶结丝带系法，明天去学校一定惊艳大家！」',
          reply: '好耶！！我要认认真真学，连大喵尾巴上的蝴蝶结我都能系得漂漂亮亮！',
          replyPose: 'cheer',
        },
      ],
    },
  ],
  qi: [
    {
      lines: [
        { speaker: 'qi', side: 'left', pose: 'think', text: '很多人问我，琴箱背面那道用金漆修补过的裂痕是怎么来的。其实那是三年前在石树田无人区，为了护住一袋手抄的古老民谣谱摔出来的。' },
        { speaker: 'nikki', side: 'right', pose: 'think', text: '对于云游诗人来说，琴和曲谱就是半条命吧。那道裂痕有没有影响它的音色？' },
        { speaker: 'qi', side: 'left', pose: 'idle', text: '高音区确实比从前暗了半分，但奇怪的是，中低音的共鸣反而多了一层历经风霜的醇厚。就像人一样，受过伤的地方，往往最懂得体恤别人的疼。' },
        { speaker: 'momo', side: 'right', pose: 'think', text: '难怪七弦每次给忙碌了一天的居民弹安眠曲，大家听着听着眼眶就会微微发热呢。' },
      ],
      choicePrompt: '夜风拂过七弦的衣袂，他将琴拨递到你手边，笑着邀请你：',
      choices: [
        {
          label: '「那道金漆裂痕就像星光的轨迹，让七弦的歌拥有了任何新琴都模仿不来的灵魂。」',
          reply: '哈哈，知音一语，胜过千金！今晚这首曲子的尾章，非为你添上一段华彩不可。',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「把你当年在石树田护下来的古曲弹给我听听吧，我想为它搭配一套充满故事感的服饰。」',
          reply: '以衣入曲，以曲伴舞……若真能成行，那便是这座海湾最风雅的夜宴了！',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「我也来试着拨三个音符！看看能不能和喷泉的水声合上拍子！」',
          reply: '请便！音乐本就不分门槛，心诚则音准，连喷泉都在为你伴奏呢。',
          replyPose: 'cheer',
        },
      ],
    },
  ],
  dada: [
    {
      lines: [
        { speaker: 'dada', side: 'left', pose: 'think', text: '在花愿镇搭配师协会总部工作的时候，每天都要处理成百上千份评级申请和奇想探索报告，有时候忙到深夜，连抬头看一眼星空的时间都没有。' },
        { speaker: 'nikki', side: 'right', pose: 'idle', text: '达达总是把最周到的指引留给每一位新人搭配师，自己却承担了最多繁琐的联络工作。' },
        { speaker: 'dada', side: 'left', pose: 'happy', text: '所以每次乘船来花愿镇分站巡访，对我来说就像是一场心灵度假！看到你把这片海湾经营得既有烟火气又充满搭配灵感，协会的前辈们全都赞不绝口呢。' },
        { speaker: 'momo', side: 'right', pose: 'cheer', text: '那是当然！咱们这儿可是把奇想美学融入了一蔬一饭、一砖一瓦！' },
      ],
      choicePrompt: '达达翻开协会联络手册，满怀期待地向你征询海湾分站的下一步计划：',
      choices: [
        {
          label: '「我希望海湾分站不仅能评定穿搭，更能成为所有旅人放下疲惫、重拾温暖的避风港。」',
          reply: '说得太好了！我会把这句话原封不动写进给花愿镇总部的年度特别报告里！',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「下次达达来海湾巡访时，把公务先放一放，我们先带你去喝杯热拿铁吧！」',
          reply: '嘿嘿，那我可就不客气啦！甜心咖啡屋现烤的杏仁可颂，我已经馋了整整半个月了！',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「等达达下次来巡访，我们就在广场办一场双城穿搭交流会吧！」',
          reply: '双城交流会！镇上的年轻人听到这个消息一定会第一时间报名参加的！',
          replyPose: 'cheer',
        },
      ],
    },
  ],
  nonoy: [
    {
      lines: [
        { speaker: 'nonoy', side: 'left', pose: 'think', text: '以前在花愿镇守着愿望大师留下的旧档案时，我常常担心自己不够成熟，接不住大家沉甸甸的期盼。' },
        { speaker: 'nikki', side: 'right', pose: 'idle', text: '但那时候诺诺伊依然勇敢地站了出来，带着千纸鹤穿过了暴风雨，不是吗？' },
        { speaker: 'nonoy', side: 'left', pose: 'shy', text: '因为那时候有暖暖和大喵一直在我身边呀！来到花愿镇之后，看着每一只纸鹤稳稳降落在起降坪上，我才真正明白——守护心愿不是一个人的苦旅，而是大家接力完成的奇迹。' },
        { speaker: 'momo', side: 'right', pose: 'happy', text: '现在的诺诺伊已经是独当一面的愿望纸鹤领航员啦！' },
      ],
      choicePrompt: '诺诺伊捧着一只折得棱角分明的金色千纸鹤递向你，轻声问道：',
      choices: [
        {
          label: '「无论诺诺伊飞向哪片天空，花愿镇永远为你留着最温暖的降落航道。」',
          reply: '嗯！！只要低头看见花愿镇的灯火，我就什么风浪都不怕了！',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「今天这只金纸鹤上，也写下诺诺伊自己的一个小小心愿吧，我们帮你一起实现！」',
          reply: '我自己的愿望吗……那就希望我们每一个人，明年的今天还能坐在一起看纸鹤起飞！',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「我们去后山观星高坡试飞吧，那里的上升气流一定能让它飞得最高！」',
          reply: '好呀！迎着海风放飞的纸鹤，翅膀都会染上星星的光泽呢！',
          replyPose: 'cheer',
        },
      ],
    },
  ],
  marques: [
    {
      lines: [
        { speaker: 'marques', side: 'left', pose: 'think', text: '守着爷爷传下来的马尔克斯服装店，说没有压力是假的。镇上的老主顾闭着眼睛都能摸出我们的针脚是不是比去年退步了。' },
        { speaker: 'nikki', side: 'right', pose: 'idle', text: '但也正因为有这份代代相传的严谨，马尔克斯服装店才能成为每一位搭配师踏上旅途的第一站呀。' },
        { speaker: 'marques', side: 'left', pose: 'happy', text: '哈哈，每次来花愿镇和当地裁缝交流制衣心得，都能帮我打破不少固步自封的老框框。传统手艺要想活下去，就得不断吸纳海风一样新鲜的灵感。' },
        { speaker: 'momo', side: 'right', pose: 'cheer', text: '小马尔克斯现在的气场，已经越来越有传奇店长的风范了！' },
      ],
      choicePrompt: '小马尔克斯展开一卷刚绘制好的联名服饰草图，诚恳地请教你：',
      choices: [
        {
          label: '「既有老字号扎实的版型筋骨，又融入了海湾轻盈的波浪褶皱，这件作品一定能成为经典！」',
          reply: '太好了！能得到暖暖的认可，我回花愿镇向爷爷交卷的时候底气十足！',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「如果在袖口加上本地擅长的植物染滚边，两家工坊的特色就更浑然一体了！」',
          reply: '好眼力！我这就去星梦裁缝铺商量配色方案！',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「等成衣做出来，我一定第一个穿上它在星光喷泉广场走一场秀！」',
          reply: '有暖暖亲自担任首席模特，这件新衣可真是蓬荜生辉了！',
          replyPose: 'cheer',
        },
      ],
    },
  ],
  giovanni: [
    {
      lines: [
        { speaker: 'giovanni', side: 'left', pose: 'think', text: '过去很长一段时间里，我被困在执念与悔恨的阴影里，以为被撕碎的纸页就再也无法拼回原来的模样。' },
        { speaker: 'nikki', side: 'right', pose: 'think', text: '乔万尼……那些过去的伤口虽然留了疤，但也让你比任何人都更懂得珍惜眼前真实的温度。' },
        { speaker: 'giovanni', side: 'left', pose: 'idle', text: '是啊。花愿镇的海风很温柔，这里的人从不追问我的过去，只是单纯地为一只折得精巧的纸鹤欢呼。能在阳光下堂堂正正地用双手创造快乐，比任何虚假的奇迹都珍贵。' },
        { speaker: 'momo', side: 'right', pose: 'happy', text: '你看镇上那些小姑娘，每次看到你折的新纸艺，眼睛都崇拜得直冒小星星呢！' },
      ],
      choicePrompt: '乔万尼将一枚用银箔纸折成的海鸥书签放在掌心，平静地看向你：',
      choices: [
        {
          label: '「欢迎真正回到阳光下，乔万尼。在花愿镇，每一页纸都可以重新写下温暖的新故事。」',
          reply: '……谢谢你，暖暖。是你让我相信，哪怕是折过无数次痕的旧纸，也能迎着海风再飞一次。',
          replyPose: 'happy',
          heartBonus: true,
        },
        {
          label: '「这枚银箔海鸥书签折得太灵动了，我们把它作为海湾图书馆与手账屋的纪念信物吧！」',
          reply: '如果我的手艺能为这座小镇留下一份小小的纪念，那是我的荣幸。',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「下次节日庆典的时候，请乔万尼为广场设计一整条会随风旋转的纸艺长廊吧！」',
          reply: '纸艺长廊吗？我已经开始在脑海里计算风向与折角的力学平衡了，拭目以待吧。',
          replyPose: 'happy',
        },
      ],
    },
  ],
  laila: [
    {
      lines: [
        { speaker: 'laila', side: 'left', pose: 'think', text: '调试过上百台老相机之后我才发现，最难调校的从来不是焦距和光圈，而是按下快门那个人心里的急躁。' },
        { speaker: 'nikki', side: 'right', pose: 'idle', text: '因为只有当摄影师真正爱上眼前的风景时，镜头捕捉到的光影才会有呼吸感，对吗？' },
        { speaker: 'laila', side: 'left', pose: 'happy', text: '一点没错！在花愿镇取景的时候，无论是炉前的火光、温室的晨雾，还是栈桥边的落日，根本不需要刻意摆拍，每一帧都是浑然天成的电影画面！' },
        { speaker: 'momo', side: 'right', pose: 'cheer', text: '尤其是把本大喵矫健的身姿拍进右下角黄金分割点的时候，那更是传世名作！' },
      ],
      choicePrompt: '莱拉举起改装过的双反相机对准你，笑着调整着取景框：',
      choices: [
        {
          label: '「来吧莱拉！把我们和海湾伙伴们并肩的笑脸，全都定格进你的岁月相册里！」',
          reply: '咔嚓——！完美！这一张的光线和你们眼里的神采，绝对能拿今年花愿镇摄影展的金奖！',
          replyPose: 'cheer',
          heartBonus: true,
        },
        {
          label: '「这次换我拿起相机，帮总是站在镜头后面的莱拉也拍一张美美的旅拍纪念照吧！」',
          reply: '诶？拍我吗？！等、等我把护目镜和发梢整理一下……好啦，麻烦把我拍得潇洒一点哦！',
          replyPose: 'shy',
          heartBonus: true,
        },
        {
          label: '「我们去后山观星高坡试试长时间曝光吧，一定能拍下星轨与海湾灯火同框的奇景！」',
          reply: '星轨配渔火！这个构图绝了，三脚架我已经背在身上了，随时可以出发！',
          replyPose: 'cheer',
        },
      ],
    },
  ],
};

// ——— 跨角色矛盾与转折剧场（第三幕·转：含第 2 处三选一互动抉择）———
// 变体数 ACT3_VARIANT_COUNT 套，按「章节在弧内的序号 + 弧主角色标签」轮换：
// 同一弧内 0/1/2/3/4/5 章分别落到不同变体；不同弧的同一序号再由角色标签错开，
// 这样 74 章里同一套变体在相同弧内的使用间隔更长，避免第 3~6 章与第 1 章逐字重复。
const SPEAKER_NAMES = {
  man: '小满', he: '青禾', xu: '阿絮', shi: '石头', nuo: '小桃', qi: '七弦',
  dada: '达达', bebe: '贝贝', nonoy: '诺诺伊', marques: '小马尔克斯', giovanni: '乔万尼', laila: '莱拉',
};
export const ACT3_VARIANT_COUNT = 6;
export const ACT4_VARIANT_COUNT = 6;

// 角色说话时的“行当语气”标签，用来让不同弧的转折段落读起来贴人：
// 只影响措辞里的自称/动作描写，不改变角色名与剧情事实。
const LEAD_STYLE = {
  man: { self: '我这双手', place: '炉台', habit: '围裙上沾着的面粉' },
  he: { self: '我这双沾泥的手', place: '田垄', habit: '掌心里那道旧茧' },
  xu: { self: '我这双握针的手', place: '裁床', habit: '指腹上被顶针磨出的薄茧' },
  shi: { self: '我这双握过舵的手', place: '栈桥', habit: '被海风吹得发糙的掌纹' },
  nuo: { self: '我这双还笨拙的手', place: '剪报本', habit: '剪报本边角磨起的毛边' },
  qi: { self: '我这双拨弦的手', place: '琴箱', habit: '琴箱背面那道金漆裂痕' },
  dada: { self: '我这双整理文书的手', place: '登记桌', habit: '美鸭梨终端上磨亮的边角' },
  nonoy: { self: '我这双修东西的手', place: '检修架', habit: '袖口蹭到的机油印' },
  marques: { self: '我这双裁料的手', place: '衣架', habit: '速写本上叠得整整齐齐的折角' },
  giovanni: { self: '我这双折纸的手', place: '纸摊', habit: '指尖被纸边划出的细痕' },
  laila: { self: '我这双端相机的手', place: '暗房', habit: '指节上洗不掉的显影液痕迹' },
};

const leadStyleOf = (id) => LEAD_STYLE[id] || { self: '我这双手', place: '工作台', habit: '磨得发亮的老工具' };

// 章节标题去掉「第一卷 · 」之类的前缀，只留标题本身，避免台词里出现卷号
export const shortTitle = (title) => String(title || '').replace(/^[^·]{0,6}·\s*/, '').trim() || '这一章';

function castOf(arc, ch) {
  const cast = Array.isArray(ch.cast) && ch.cast.length ? ch.cast : (arc.cast || [arc.npcId || 'man', 'he']);
  const leadId = arc.npcId || cast[0] || 'man';
  const others = cast.filter((c) => c !== leadId);
  const guest1 = others[0] || leadId;
  const guest2 = others[1] || guest1;
  return { cast, leadId, guest1, guest2 };
}

// ——— 章节标题 × 角色：让「同一套变体」在不同章节读起来也不逐字相同 ———
// 只追加一句与本章标题/角色绑定的短句，不改变语义与结构（每章仍是 3 处三选一）。
// 复用序曲时，把最后一句换成本章专属的收束句（只出现一次标题，避免同一句话里标题重复两遍）
const ACT1_TIE = {
  nikki: [
    (f) => `（把「${f}」这几个字在手账页眉写了一遍，深吸一口气，这才推开眼前的门。）`,
    (f) => `（窗外的光正好落在手账摊开的那一页上，那一页写着「${f}」。）`,
    (f) => `（在心里默念了一遍「${f}」，把裙摆抚平，准备好好看这一场。）`,
  ],
  momo: [
    (f) => `本大喵已经把这句记在小本子第一行啦：今天要办成「${f}」！`,
    (f) => `「${f}」听起来就很有意思！本大喵的鼻子负责先探探路！`,
    (f) => `冲着「${f}」这四个字，本大喵今天也绝对不偷懒！`,
  ],
  other: [
    (f, name) => `${name}轻轻念了一遍「${f}」，像是要把这几个字先在心里安顿好。`,
    (f, name) => `${name}抬手指了指门里：「这就是「${f}」了，进来吧。」`,
    (f, name) => `${name}笑着侧过身，把「${f}」的门槛让给暖暖和大喵。`,
  ],
};

function titleTieLine(ch, who, chIdx) {
  const scene = CHAPTER_SCENES[ch.id];
  if (!scene) return '（大家在门前停了一会儿，等对方准备好再继续交谈。）';
  return who === 'momo' ? `先别急，${scene.prop}的事我们一起看明白！`
    : who === 'nikki' ? `（留意到${scene.observation}，暖暖没有急着开口。）`
    : `${chapterVoice(who, chIdx)}${scene.issue}，我想和你商量一下。`;
}

function tieChoiceOptions(options, ch, chIdx) {
  const focus = shortTitle(ch.title);
  return options.map((opt, i) => ({
    ...opt,
    // 只在首个选项上追加一句与本章标题绑定的状语；措辞按章节序号轮换，避免同一变体跨章逐字相同。
    label: i === 0
      ? `${opt.label.slice(0, -1)}——${['为了「', '就为「', '就着「', '顺着「'][chIdx % 4]}${focus}」。」`
      : opt.label,
  }));
}

function buildAct3ConflictBlock(arc, ch, chIdx) {
  const { leadId, guest1, guest2 } = castOf(arc, ch);
  const scene = CHAPTER_SCENES[ch.id];
  if (!scene) throw new Error('缺少章节事件：' + ch.id);
  const line = (speaker, text, pose = 'idle') => ({ speaker, side: speaker === 'nikki' || speaker === 'momo' ? 'right' : 'left', pose, text });
  return [
    line(leadId, `${chapterVoice(leadId, 0)}眼下的问题是${scene.issue}。`, 'think'),
    line(guest1, `先看清楚：${scene.observation}。这件事不能只凭着急下结论。`, 'think'),
    line(guest2, `我可以${scene.support}。需要停一下检查的时候，就叫住我。`),
    line('nikki', `我们可以先${scene.action}。如果情况和预想的不一样，就一起调整。`),
    line('momo', `那我先看好旁边的东西，不乱碰${scene.prop}，等你们说需要帮忙再搭手！`, 'happy'),
    { ...line(leadId, `关于${scene.prop}，你希望我们从哪一步开始？`, 'think'),
      choices: chapterChoices(scene, leadId, 'act', [
        { replyPose: 'cheer', heartBonus: true }, { replyPose: 'happy', heartBonus: true },
        { replyPose: 'idle', ...((chIdx + String(leadId).charCodeAt(0) % ACT3_VARIANT_COUNT) % ACT3_VARIANT_COUNT === 5 ? { heartBonus: true } : {}) },
      ]) },
  ];
}

function buildAct4EpilogueBlock(arc, ch, chIdx) {
  const { leadId, guest1 } = castOf(arc, ch);
  const leadName = SPEAKER_NAMES[leadId] || '伙伴';
  const g1Name = SPEAKER_NAMES[guest1] || '伙伴';
  const focus = shortTitle(ch.title);

  const leadTag = String(leadId).charCodeAt(0) % ACT4_VARIANT_COUNT;
  const variant = (chIdx + leadTag) % ACT4_VARIANT_COUNT;

  if (variant === 0) {
    return [
      { speaker: guest1, side: 'left', pose: 'happy', text: `看来今天这趟没白来。看到${leadName}眼角眉梢重新舒展开的笑意，连海湾吹来的晚风都比刚才甜了三分。` },
      { speaker: leadId, side: 'left', pose: 'cheer', text: `谢谢你们，暖暖、大喵，还有${g1Name}。原本以为「${focus}」只是一桩寻常的小镇日常，却因为有你们并肩，变成了我永远舍不得忘掉的珍贵篇章。` },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: `嘿嘿，这一幕可得好好记进手账里！「${focus}」办成了，本大喵的功勋章是不是也该多盖一枚啦！` },
      { speaker: 'nikki', side: 'right', pose: 'happy', text: `（合上手账时，${['星光正从窗棂上一点一点退下去', '窗外的灯影晃了晃，像在替这一天轻轻点头', '夜风把书页翻了过去，正好停在新的一页'][chIdx % 3]}。新的故事还在前方等待着我们。）` },
    ];
  }
  if (variant === 1) {
    return [
      { speaker: 'nikki', side: 'right', pose: 'photo_heart', text: `（把「${focus}」最后一页的墨迹吹干，合上手账本时，纸页间还留着这一天阳光的温度。）` },
      { speaker: leadId, side: 'left', pose: 'shy', text: `暖暖，等我把「${focus}」的这些心得整理好，第一步就想先拿给你看。你总能读出我自己都没留意的那部分。` },
      { speaker: 'momo', side: 'right', pose: 'idle', text: `那我也要第一个看！我要负责指出哪些地方应该有五花肉的香味！` },
      { speaker: guest1, side: 'left', pose: 'cheer', text: `就你最会转移话题！不过……今天的「${focus}」，的确值得在花愿镇的小报上留一行字呢。` },
    ];
  }
  if (variant === 2) {
    return [
      { speaker: leadId, side: 'left', pose: 'idle', text: `收工时抬头才发现，「${focus}」忙到现在，天边已经染成蜜糖色了。` },
      { speaker: guest1, side: 'left', pose: 'happy', text: `是啊，专注的时候连天黑都不知道。好在这一次，我们谁都没有只顾自己低头忙。` },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: `那就趁夕阳还在，本大喵提议：谁都不许立刻走开！先在这里站着看完整整一整个日落！` },
      { speaker: 'nikki', side: 'right', pose: 'photo_star', text: `（并肩站在花愿镇的晚照里，把「${focus}」写进手账的最后一格，也把这天的橘色悄悄记在心里。）` },
    ];
  }
  if (variant === 3) {
    return [
      { speaker: leadId, side: 'left', pose: 'shy', text: `其实到这一刻我才敢承认：做「${focus}」之前，我一直担心自己做不好，怕大家失望。` },
      { speaker: guest1, side: 'left', pose: 'think', text: `现在呢？` },
      { speaker: leadId, side: 'left', pose: 'cheer', text: `现在还担心，但已经不再怕了。因为我知道，就算哪里做歪了，身边会有人帮我把线接上。` },
      { speaker: 'nikki', side: 'right', pose: 'happy', text: `（把这句话原原本本写进「${focus}」的页脚，因为它比任何一句评价都更值得存档。）` },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: `本大喵负责监督！线要是接歪了，我就用胡子帮你把线头捋直——虽然从没成功过！` },
    ];
  }
  if (variant === 4) {
    return [
      { speaker: 'momo', side: 'right', pose: 'happy', text: `啊——肚子饿了！「${focus}」从早忙到晚，本大喵的肚子已经在唱黄昏小调了！` },
      { speaker: guest1, side: 'left', pose: 'cheer', text: `赞同！今天这摊事能圆满收场，怎么也该有一顿热腾腾的犒劳吧？` },
      { speaker: leadId, side: 'left', pose: 'happy', text: `那就我来请。不用多讲究，一锅热汤、几片烤面包，配着今天的「${focus}」慢慢聊。` },
      { speaker: 'nikki', side: 'right', pose: 'photo_happy', text: `（看着锅里升起的热气，忽然觉得手账写得好不好都没那么重要了——重要的是此刻坐在一起的人。）` },
    ];
  }
  return [
    { speaker: guest1, side: 'left', pose: 'think', text: `你有没有发现，今天花愿镇的风，好像比往常都要轻一点？` },
    { speaker: 'nikki', side: 'right', pose: 'idle', text: `（听着远处一阵一阵的海浪，把「${focus}」的余韵慢慢写下去，笔画也比平时更稳。）` },
    { speaker: leadId, side: 'left', pose: 'happy', text: `那是因为心里的事终于落了地。今天之后，「${focus}」就不再是压着人的难题，而是能笑着讲出来的故事了。` },
    { speaker: 'momo', side: 'right', pose: 'cheer', text: `那这个故事里必须有一行写着：关键时刻，有一只了不起的大喵！` },
    { speaker: 'nikki', side: 'right', pose: 'photo_heart', text: `（笑着补上那一行，然后郑重地合上本子。花愿镇的夜还很温柔，明天还会有新的一页。）` },
  ];
}

// ——— 第二幕·承的角色差异化（同一弧内第 2 次及以后出现时，不再复读第一段往事）———
// 台词里引用的角色名必须在本章 cast 内，所以这里统一按 cast 取名（未在场角色只用「大家」这类泛称）。
const ACT2_LEAD_NAMES = {
  man: '小满', he: '青禾', xu: '阿絮', shi: '石头', nuo: '小桃', qi: '七弦',
  dada: '达达', nonoy: '诺诺伊', marques: '小马尔克斯', giovanni: '乔万尼', laila: '莱拉',
};

// 同一弧内第 1 章的完整往事通常有 4 句，后续章节改用 5 句差异化开场：
// 这样既不再复读，也不会让章节总句数跌破 25 句的下限。
const ACT2_VARIANT_MIN = 5;

function buildAct2Variant(leadId, ch, cast, chIdx, minLines = 4) {
  const leadName = ACT2_LEAD_NAMES[leadId] || '伙伴';
  const focus = shortTitle(ch.title);
  const style = leadStyleOf(leadId);
  const others = (cast || []).filter((c) => c !== leadId);
  const guest = others[0] || leadId;
  const guestName = ACT2_LEAD_NAMES[guest] || '伙伴';
  const otherNote = others.length ? `${guestName}后来才说，那天的${leadName}一直笑着，笑得让人更不放心。` : '那天谁都没多问，可谁都没真的放心。';
  const tail = minLines > 4 ? [
    { speaker: 'nikki', side: 'right', pose: 'think', text: `那就把「${focus}」当成今天要一口气走完的一小段路吧，走不动就停下来喝口水。` },
    minLines > 5
      ? { speaker: 'momo', side: 'right', pose: 'happy', text: `本大喵负责背水壶！虽然我可能半路先喝掉一半。` }
      : null,
  ].filter(Boolean) : [];
  const withTail = (lines) => [...lines, ...tail];

  // 第 1 次（chIdx === 0）仍使用完整的角色深层往事，保证人物弧光先立住；
  // 第 2 次起改用「当下这一刻」的小切口，贴合章节标题与在场角色，避免整段复读。
  if (chIdx === 0) return null;
  const variant = (chIdx - 1) % 6;
  if (variant === 0) {
    return withTail([
      { speaker: leadId, side: 'left', pose: 'idle', text: `做「${focus}」之前，我先把可能要用的东西都摆出来了。你看，${style.self}摊开，反倒是心里最没底的时刻。` },
      { speaker: 'nikki', side: 'right', pose: 'think', text: `越是想做好的事，越会怕辜负吧？` },
      { speaker: leadId, side: 'left', pose: 'shy', text: `嗯。手艺这东西不撒谎，做得够不够，一上手就知道。所以我才总想着，再多练一遍。` },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: `那本大喵负责当第一个验收官！我嘴巴刁得很，能让我点头，就准没错！` },
    ]);
  }
  if (variant === 1) {
    return withTail([
      { speaker: 'nikki', side: 'right', pose: 'idle', text: `（${leadName}${style.place}边的灯比平时亮了一格，像是早就把要用的东西都摆好了。）` },
      { speaker: leadId, side: 'left', pose: 'happy', text: `被你发现了。我睡不着的时候就喜欢提前把「${focus}」要用的东西一件件摆整齐，摆着摆着心就静了。` },
      { speaker: guest, side: 'left', pose: 'idle', text: `我以前也这样。东西摆整齐，不等于事情就能顺，可至少能少慌一点。` },
      { speaker: 'momo', side: 'right', pose: 'think', text: `原来你们大人静心的办法，是把东西排排队呀。本大喵静心的办法是把它们吃进肚子里。` },
    ]);
  }
  if (variant === 2) {
    return withTail([
      { speaker: guest, side: 'left', pose: 'think', text: `「${focus}」这件事，我原以为${leadName}会有点发怵，没想到你反倒先把最难的一步想好了。` },
      { speaker: leadId, side: 'left', pose: 'idle', text: `发怵是会发怵的。但这一步如果连想都不敢想，那就真的走不过去了。` },
      { speaker: 'nikki', side: 'right', pose: 'happy', text: `先把最难的一步想清楚，剩下的路就只是走路而已了。` },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: `而且路上还有本大喵呢！走累了我就拽着暖暖的裙角，你们拽着我的斗篷！` },
    ]);
  }
  if (variant === 3) {
    return withTail([
      { speaker: leadId, side: 'left', pose: 'shy', text: `说出来你可能不信，我最近梦里全是「${focus}」的画面——有时候顺得不可思议，有时候怎么都做不好。` },
      { speaker: 'nikki', side: 'right', pose: 'think', text: `大概是因为白天一直在想它吧。越在意的事，越会在梦里翻来覆去。` },
      { speaker: guest, side: 'left', pose: 'happy', text: `我倒是觉得这是好事。梦里都在推演，说明你已经把它当成自己真正的事了。` },
      { speaker: 'momo', side: 'right', pose: 'happy', text: `本大喵的梦里全是五花肉——这么说来，五花肉也是我真正的事了！` },
    ]);
  }
  if (variant === 4) {
    return withTail([
      { speaker: leadId, side: 'left', pose: 'think', text: `我数了数，「${focus}」要顾到的细节，比我一开始以为的多得多。${style.habit}一天下来都硬了一圈。` },
      { speaker: 'nikki', side: 'right', pose: 'idle', text: `那就别全都自己顾。有些细节交给我们，你只管盯最要紧的那几处。` },
      { speaker: guest, side: 'left', pose: 'cheer', text: `对啊，手多的好处，就是能把细碎的活儿分掉一大半。` },
      { speaker: 'momo', side: 'right', pose: 'cheer', text: `本大喵虽然只有两只爪子，但抓东西的时候那叫一个稳！` },
    ]);
  }
  return withTail([
    { speaker: leadId, side: 'left', pose: 'happy', text: `刚才把「${focus}」的第一步试了一遍，居然比自己想得顺一点。` },
    { speaker: 'nikki', side: 'right', pose: 'happy', text: `看吧，你总把难处想得太细，把自己的进步想得太少。` },
    { speaker: guest, side: 'left', pose: 'happy', text: `${otherNote}` },
    { speaker: 'momo', side: 'right', pose: 'cheer', text: `那就趁着顺，一鼓作气！本大喵举着旗子给你们喊号子！` },
  ]);
}

// ——— 第二幕·深谈（Act II-B）：角色匠心器物与风物深谈（8 句/章，章章唯一，严格遵守 cast 在场约束）———
function buildAct2BCraftImmersionBlock(arc, ch, chIdx) {
  const { leadId, guest1, guest2 } = castOf(arc, ch);
  const scene = CHAPTER_SCENES[ch.id];
  if (!scene) throw new Error('缺少章节事件：' + ch.id);
  const line = (speaker, text, pose = 'idle') => ({ speaker, side: speaker === 'nikki' || speaker === 'momo' ? 'right' : 'left', pose, text });
  return [
    line('nikki', `（大家的视线落在${scene.prop}上。${scene.issue}，这个细节让交谈暂时停了下来。）`, 'think'),
    line(leadId, `${chapterVoice(leadId, 1)}${scene.observation}。以前我往往只顾着赶下一步。`, 'think'),
    line('nikki', `不用今天就把一切做到最好。先想清楚怎么照顾好${scene.prop}，我们已经有了起点。`),
    line(guest1, `如果要${scene.action}，我会先把旁边的位置让出来，不催着你做。`),
    line(leadId, `我还想${scene.memory}。不是为了证明自己，只是舍不得忘了为什么在这里停下来。`, 'shy'),
    line('momo', `那就先别收走${scene.prop}！本大喵也想把你们刚才发现的事听完整。`, 'happy'),
    line(guest2, `等这件事告一段落，我们再看看：${scene.observation}，那时会不会有新的意思。`),
    line('nikki', `嗯。先说清${scene.issue}，再动手，谁都不必独自猜答案。`, 'happy'),
  ];
}

function buildAct3BExecutionMontageBlock(arc, ch, chIdx) {
  const { leadId, guest1, guest2 } = castOf(arc, ch);
  const scene = CHAPTER_SCENES[ch.id];
  if (!scene) throw new Error('缺少章节事件：' + ch.id);
  const line = (speaker, text, pose = 'idle') => ({ speaker, side: speaker === 'nikki' || speaker === 'momo' ? 'right' : 'left', pose, text });
  return [
    line(leadId, `（先${scene.action}，做完后没有急着接下一步，而是回头看了一眼。）`, 'think'),
    line(guest1, `我这边也会${scene.support}。刚才说好的分工，现在就慢慢做完。`),
    line('nikki', `看，${scene.observation}。认真留意过，才知道眼前发生了什么变化。`, 'happy'),
    line(leadId, `${chapterVoice(leadId, 2)}${scene.result}。这才是我想好好留下的结果。`, 'happy'),
    line('momo', `${scene.result}……这回我知道大家为什么这么在意${scene.prop}啦！`, 'cheer'),
    line(guest2, `等一下，我还想${scene.memory}。这件小事也值得和结果一起留下。`),
    line('nikki', `那就把${scene.prop}放在我们都能看见的地方，等主人决定接下来怎么做。`, 'happy'),
  ];
}

// ——— 将全部 74 章扩充为 24~29 句/章 + 3 处三选一抉择的长篇四幕剧 ———
export function applyLongformStoryExpansion(arcs) {
  for (const arc of arcs) {
    const cast = Array.isArray(arc.cast) && arc.cast.length ? arc.cast : [arc.npcId || 'man', 'he'];
    const leadId = arc.npcId || cast[0] || 'man';
    for (let chIdx = 0; chIdx < arc.chapters.length; chIdx++) {
      const ch = arc.chapters[chIdx];
      if (!ch || !Array.isArray(ch.lines) || ch._longformApplied) continue;
      ch._longformApplied = true;

      // 1. 第一幕·起：场景氛围序曲（4句）
      // 同一 arc 的第 2~N 章如果复用同一段序曲，就在末尾换成一句标题绑定的短句，
      // 保留晨昏/器物描写的语义，但避免整段逐字重复。
      const sceneList = SCENE_ACT1_OPENERS[ch.scene] || SCENE_ACT1_OPENERS.plaza;
      const reused = chIdx >= sceneList.length;
      const act1Lines = sceneList[chIdx % sceneList.length].map((l) => ({ ...l }));
      if (reused) {
        const last = act1Lines[act1Lines.length - 1];
        last.text = titleTieLine(ch, last.speaker, chIdx);
      }

      // 2. 第二幕·承：角色深层往事与第 1 处三选一抉择（5~6句）
      const act2Pool = LEAD_ACT2_DEEPENING[leadId] || LEAD_ACT2_DEEPENING.man;
      const act2Def = act2Pool[chIdx % act2Pool.length];
      // 第一段往事只在弧内首次出现时完整讲述；之后按章节与在场角色换用差异化开场，
      // 避免同一弧第 3~6 章把第 1 章那段往事逐字复读。
      const act2Alt = buildAct2Variant(leadId, ch, ch.cast || cast, chIdx, ACT2_VARIANT_MIN);
      const act2Lines = [
        ...(act2Alt || act2Def.lines).map((l) => ({ ...l })),
        {
          speaker: leadId,
          side: 'left',
          pose: 'think',
          text: `你怎么看${CHAPTER_SCENES[ch.id].prop}眼前的情况？`,
          choices: chapterChoices(CHAPTER_SCENES[ch.id], leadId, 'observe', act2Def.choices),
        },
      ];

      // 3. 第三幕·转：跨角色冲突交锋与第 2 处三选一抉择（6句）
      // 这一步会改写 ch.lines，所以原章的高潮抉择要先在这里取出来，
      // 之后按「起 → 原章前半 → 承 → 转 → 原章后半（含高潮抉择）→ 合」重新组装；
      // 否则高潮抉择会被转幕顶到第 5 位，章节里出现第 4 处抉择，违反每章 3 处的结构。
      const origLines = ch.lines.slice();
      const splitPoint = Math.max(2, Math.floor(origLines.length / 2));
      const origFirstHalf = origLines.slice(0, splitPoint);
      const origSecondHalf = origLines.slice(splitPoint);
      const act3Lines = buildAct3ConflictBlock(arc, ch, chIdx);

      // 4. 第四幕·合：原章节核心高潮 + 第 3 处抉择 + 余韵尾声（4句）
      const act4Epilogue = buildAct4EpilogueBlock(arc, ch, chIdx);

      const act2BLines = buildAct2BCraftImmersionBlock(arc, ch, chIdx);
      const act3BLines = buildAct3BExecutionMontageBlock(arc, ch, chIdx);

      ch.lines = [
        ...act1Lines,
        ...origFirstHalf,
        ...act2Lines,
        ...act2BLines,
        ...act3Lines,
        ...act3BLines,
        ...origSecondHalf,
        ...act4Epilogue,
      ];
    }
  }
  arcs.extraMainArcs = [MAIN_TUTORIAL_ARC, BRANCH_CHRONICLES_ARC];
  return arcs;
}
