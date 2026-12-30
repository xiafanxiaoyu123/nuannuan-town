// 暖暖小镇 · Galgame 原作访客篇章剧本（达达 / 诺诺伊 / 小马尔克斯 / 乔万尼 / 莱拉）
const L = (speaker, text, pose = 'idle', side = null) => ({ speaker, text, pose, side });

export const VISITOR_STORY_ARCS = [
  {
    id: 'dada', group: 'visitor', npcId: 'dada', title: '海湾分部联络簿', subtitle: '达达 · 原作访客篇章（全3幕）',
    color: '#f08aa6', where: '星光喷泉东侧', loc: { x: 1.8, z: 4.3, zone: 'town', where: '达达' },
    desc: '来自花愿镇搭配师协会的活力联络员，为你带来协会课题与奇迹大陆的时尚风向。',
    chapters: [
      {
        id: 'dada_1', title: '第一幕 · 粉色爱心墨镜的考察官', scene: 'plaza',
        req: { quest: 0 }, reward: { coins: 70 },
        summary: '在喷泉广场与达达叙旧，接下花愿镇搭配师协会的海湾联络课题。',
        lines: [
          L('dada', '锵锵——把墨镜往上推一推，让我看看暖暖今天的气色！嗯，海风把你的笑容养得更灿烂啦！', 'wave', 'left'),
          L('nikki', '达达特地从花愿镇赶过来，一路上辛苦啦！协会最近也一切顺利吗？', 'photo_happy', 'right'),
          {
            speaker: 'dada', pose: 'photo_greeting', side: 'left',
            text: '协会可热闹了！大家都听说你在花愿镇把小院和店铺打理得有声有色，特地让我带了纪念课题过来考考你！',
            choices: [
              { label: '「尽管放马过来，我和大喵随时接受协会的考验！」', reply: '就是要有这股自信！完成课题后我可是准备了特别纪念品的哦！', replyPose: 'cheer' },
              { label: '「正好带达达参观一下海湾的咖啡屋和花语小筑！」', reply: '太棒啦！我早就想尝尝小满做的曲奇了！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'dada_2', title: '第二幕 · 美鸭梨通讯里的捷报', scene: 'plaza',
        req: { canonDone: 1 }, reward: { coins: 100 },
        summary: '完成达达的一项联络课题，听她分享花愿镇伙伴们的近况与问候。',
        lines: [
          L('dada', '滴——美鸭梨打卡成功！暖暖你看，我刚把你在海湾的活跃记录同步回协会，大家都给你点了大大的赞！', 'cheer', 'left'),
          L('momo', '快看看有没有人给本大喵寄五花肉礼盒！', 'wave', 'right'),
          {
            speaker: 'dada', pose: 'photo_happy', side: 'left',
            text: '看到你在海湾交到这么多知心朋友，我替你感到高兴。搭配师的力量，本来就该像这样温暖身边的每一座小镇呀。',
            choices: [
              { label: '「也请达达替我向花愿镇的大家带去海湾的问候！」', reply: '包在我身上！下次来访我再给你带最新的协会周刊！', replyPose: 'photo_salute' },
              { label: '「达达常来海湾休息吧，这里永远欢迎你！」', reply: '嘿嘿，那我就把这里当成我的第二度假基地啦！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'dada_3', title: '第三幕 · 双镇连心的星芒勋章', scene: 'plaza',
        req: { canonAll: true }, reward: { coins: 160 },
        summary: '圆满达成达达的所有协会课题，让花愿镇与海风岛的航线紧密相连。',
        lines: [
          L('dada', '太了不起了暖暖！所有的联络课题全部满分达成！你已经正式成为花愿镇的荣誉首席驻地搭配师啦！', 'cheer', 'left'),
          L('nikki', '不知不觉已经在这里留下了这么多珍贵的回忆，也谢谢达达一直为我们牵线搭桥。', 'photo_curtsy', 'right'),
          {
            speaker: 'dada', pose: 'photo_heart', side: 'left',
            text: '无论是镇中心的广场还是海边的栈桥，只要有暖暖在的地方，永远都闪耀着最棒的奇想光芒！',
            choices: [
              { label: '「我们的奇想之旅，还会向着更广阔的天空延伸！」', reply: '嗯！无论暖暖飞向哪里，达达永远是你最可靠的联络员！', replyPose: 'cheer' },
              { label: '「来，对着镜头比个心，记下这圆满的一刻！」', reply: '茄子——！美鸭梨头版头条预定！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'nonoy', group: 'visitor', npcId: 'nonoy', title: '折翼纸鹤与海风航线', subtitle: '诺诺伊 · 原作访客篇章（全3幕）',
    color: '#c9412f', where: '千纸鹤起降坪', loc: { x: 25, z: -2.6, zone: 'town', where: '诺诺伊' },
    desc: '守护大纸鹤的红发少女，为了开辟通往海湾的空中航线而降落此地，更在小镇安下了温暖的新家。',
    chapters: [
      {
        id: 'nonoy_1', title: '第一幕 · 散落海湾的金色齿轮', scene: 'crane',
        req: { quest: 1 }, reward: { coins: 80, nonoyLove: 1 },
        summary: '在东侧停机坪遇见正在检修大纸鹤的诺诺伊，了解试飞迫降的来龙去脉。',
        lines: [
          L('nonoy', '呼……尾翼的折痕调正了，可是主发条的三颗传动齿轮在穿过海雾时松脱掉进镇子里了。', 'work', 'left'),
          L('nikki', '诺诺伊！没想到会在这里见到你和这只漂亮的大纸鹤，人没有受伤吧？', 'photo_happy', 'right'),
          {
            speaker: 'nonoy', pose: 'photo_greeting', side: 'left',
            text: '是暖暖和大喵！太好了，看到熟悉的面孔我一下子就安心了。这只大纸鹤正在试飞连接海湾的新航线，你们能帮我留意一下散落的零件吗？',
            choices: [
              { label: '「交给我们吧！我们对小镇的街角已经很熟了！」', reply: '谢谢你暖暖！有你们帮忙，大纸鹤一定很快就能重新振翅！', replyPose: 'cheer' },
              { label: '「先喝口热茶歇一歇，零件我们陪你一起找！」', reply: '嗯！海湾的风暖洋洋的，连等待的时光都变得温柔起来了。', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'nonoy_2', title: '第二幕 · 重返云端的纯白羽翼', scene: 'crane',
        req: { nonoyGear: true }, reward: { coins: 120, nonoyLove: 1 },
        summary: '帮诺诺伊找回全部零件修复大纸鹤，并肩乘风俯瞰整座花愿镇。',
        lines: [
          L('nonoy', '咔哒——最后一颗齿轮严丝合缝！看，大纸鹤的翅膀已经在迎着海风轻轻扇动了！', 'cheer', 'left'),
          L('momo', '哇哦！站在大纸鹤背上往下看，连后院菜地里的大南瓜都看得一清二楚！', 'cheer', 'right'),
          {
            speaker: 'nonoy', pose: 'photo_heart', side: 'left',
            text: '以前每次试飞我都是一个人握着导航仪，今天有暖暖站在身边，连高空的风都变得一点也不冷了。',
            choices: [
              { label: '「以后无论哪条航线，我都会在地面为你点亮引航灯！」', reply: '那我就顺着暖暖点亮的光，一次次飞回这座海湾！', replyPose: 'photo_heart' },
              { label: '「既然这么喜欢这里，不如在海湾也布置一间落脚的小屋吧！」', reply: '真的可以吗？其实……我早就看中北边那块安静的林间空地了！', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'nonoy_3', title: '第三幕 · 纸鹤归巢的第二故乡', scene: 'crane',
        req: { nonoyLove: 5 }, reward: { coins: 180, nonoyLove: 1 },
        summary: '与诺诺伊培养出深厚羁绊，在她的海湾小家里共享温馨的下午茶时光。',
        lines: [
          L('nonoy', '暖暖，快请进！桌上的小纸鹤风铃是用翱翔纸折的，窗帘也是照着你喜欢的色调挑的。', 'photo_greeting', 'left'),
          L('nikki', '屋子里到处都井井有条又充满暖意，完全就是诺诺伊的风格呢！', 'photo_happy', 'right'),
          {
            speaker: 'nonoy', pose: 'photo_heart', side: 'left',
            text: '是暖暖让我明白，守护愿望的人也同样可以被别人的温柔守护。这里已经是我最珍视的第二故乡了。',
            choices: [
              { label: '「欢迎正式成为花愿镇的一员，邻居诺诺伊！」', reply: '嗯！请多指教，我最重要的挚友暖暖！', replyPose: 'cheer' },
              { label: '「今天不聊航线也不修机械，我们安心喝一壶花果茶吧！」', reply: '好呀，这一整个下午的时光，全都留给你！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'marques', group: 'visitor', npcId: 'marques', title: '远行衣箱与海风裁片', subtitle: '小马尔克斯 · 原作访客篇章（全3幕）',
    color: '#d9783c', where: '裁缝铺东侧', loc: { x: 18.2, z: -9.5, zone: 'town', where: '小马尔克斯' },
    desc: '戴着卡其报童帽的马尔克斯服装店继承人，带着精选衣料与经典版型来到海湾采风。',
    chapters: [
      {
        id: 'marques_1', title: '第一幕 · 报童帽少年的移动衣橱', scene: 'tailor',
        req: { quest: 1 }, reward: { coins: 70 },
        summary: '在裁缝铺旁偶遇支起旅行衣架的小马尔克斯，探讨海湾气候与布料穿搭。',
        lines: [
          L('marques', '唔，海湾的日照比镇上更亮，领口如果改用透气亚麻配浅色滚边，穿起来一定会更舒服……啊，暖暖！', 'work', 'left'),
          L('nikki', '小马尔克斯！你也来花愿镇进货采风了吗？', 'photo_happy', 'right'),
          {
            speaker: 'marques', pose: 'photo_greeting', side: 'left',
            text: '是啊！我想做一批既耐海风吹拂、又不失优雅剪裁的旅行衣装。暖暖见多识广，快来帮我参谋参谋！',
            choices: [
              { label: '「轻盈的裙摆加上防风短披肩，一定很受欢迎！」', reply: '记下来了！每次和暖暖聊完，我的设计笔记都能多写三页！', replyPose: 'cheer' },
              { label: '「先让我看看你这次带来的限定挂件和衣服吧！」', reply: '哈哈，早就知道你会感兴趣，最好的款式都挂在第一排呢！', replyPose: 'photo_happy' },
            ],
          },
        ],
      },
      {
        id: 'marques_2', title: '第二幕 · 经典店牌与年轻人的新意', scene: 'tailor',
        req: { marquesBought: 1 }, reward: { coins: 110 },
        summary: '选购小马尔克斯带来的巡展商品，听他倾诉继承老字号服装店的成长心路。',
        lines: [
          L('marques', '谢谢惠顾！看到自己挑的款式穿在暖暖身上这么合身，我总算松了一口气。', 'photo_happy', 'left'),
          L('nikki', '小马尔克斯的眼光一直很稳重呢，连小桃刚才都在偷偷研究你的缝线工艺。', 'idle', 'right'),
          {
            speaker: 'marques', pose: 'idle', side: 'left',
            text: '其实接手店里生意的时候，我常担心自己只会守着爷爷留下的老样子。直到走出花愿镇来到海湾，我才敢尝试更鲜亮的色彩。',
            choices: [
              { label: '「守住踏实的针脚，再绣上属于你的新风景，这就是最好的传承呀。」', reply: '说得太好了……我回去一定要把这句话贴在裁剪台前面！', replyPose: 'photo_heart' },
              { label: '「你和小桃切磋交流的样子，已经很有店长风范了！」', reply: '咳、店长风范什么的我还差得远，不过我会继续加油的！', replyPose: 'photo_shy' },
            ],
          },
        ],
      },
      {
        id: 'marques_3', title: '第三幕 · 联名巡展的最高赞誉', scene: 'tailor',
        req: { marquesAll: true }, reward: { coins: 160 },
        summary: '集齐小马尔克斯巡展的全部珍藏，相约下一季的海湾时装盛典。',
        lines: [
          L('marques', '这一整个巡展衣箱的款式都被暖暖收入衣橱了！这下回花愿镇我可要被大家羡慕死了！', 'cheer', 'left'),
          L('momo', '那下次来记得给本大喵也带一顶帅气的报童帽！', 'wave', 'right'),
          {
            speaker: 'marques', pose: 'photo_salute', side: 'left',
            text: '谢谢你暖暖，是你的搭配让这些布料真正活了过来。马尔克斯服装店永远为你留着贵宾席！',
            choices: [
              { label: '「期待小马尔克斯下一季的新作！」', reply: '一定不负期待！我们海湾见，也花愿镇见！', replyPose: 'cheer' },
              { label: '「回去路上注意安全，代我向镇上的大家问好！」', reply: '放心吧！等新面料染好，我第一时间乘纸鹤送来！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'giovanni', group: 'visitor', npcId: 'giovanni', title: '千纸鹤的微风祝祷', subtitle: '乔万尼 · 原作访客篇章（全3幕）',
    color: '#8a6ad0', where: '喷泉广场西侧', loc: { x: -3.2, z: 6.4, zone: 'town', where: '乔万尼' },
    desc: '沉静温和的愿望翱翔纸手艺人，在喷泉旁折出一只只承载祈愿与祝福的轻盈纸鹤。',
    chapters: [
      {
        id: 'giovanni_1', title: '第一幕 · 指尖折痕里的风向', scene: 'plaza',
        req: { quest: 1 }, reward: { coins: 70 },
        summary: '在喷泉广场西侧驻足，看乔万尼用特制的愿望翱翔纸折出随风轻颤的纸鹤。',
        lines: [
          L('giovanni', '把边角对齐，顺着纸纤维的纹理轻轻压实……这样当海风吹过时，翅膀才不会偏航。', 'work', 'left'),
          L('nikki', '乔万尼折的纸鹤，挂在木架上像随时都会活过来飞向天空一样。', 'photo_happy', 'right'),
          {
            speaker: 'giovanni', pose: 'photo_greeting', side: 'left',
            text: '又见面了，暖暖。花愿镇的风很清澈，没有多余的杂音，很适合让纸鹤替人们把心愿带去高处。',
            choices: [
              { label: '「我也想折一只纸鹤，为小镇的朋友们祈福。」', reply: '挑一张你喜欢的翱翔纸吧，你的心意一定能飞得很稳。', replyPose: 'photo_heart' },
              { label: '「乔万尼在这里摆摊，看起来比以前放松了许多呢。」', reply: '是啊……听着喷泉和孩子们的笑声，心里的褶皱也像被抚平了一样。', replyPose: 'photo_happy' },
            ],
          },
        ],
      },
      {
        id: 'giovanni_2', title: '第二幕 · 飞越海面的金色寄语', scene: 'plaza',
        req: { giovanniCrane: 1 }, reward: { coins: 110 },
        summary: '与乔万尼一同放飞愿望纸鹤，探讨「愿望」真正的重量与归宿。',
        lines: [
          L('giovanni', '看，你刚才放飞的那只纸鹤，顺着上升气流越过钟楼屋顶了。', 'idle', 'left'),
          L('nikki', '在阳光底下变成了一点金色的星光，真希望它能顺顺利利飞到想去的地方。', 'photo_happy', 'right'),
          {
            speaker: 'giovanni', pose: 'photo_greeting', side: 'left',
            text: '我曾见过太多人因为执着于愿望的结果而迷失。但在这里看着暖暖每天脚踏实地种花、做衣服，我才越发明白——实现愿望的过程本身，就已经是救赎了。',
            choices: [
              { label: '「因为认真生活的每一天，本身就在闪闪发光呀。」', reply: '是啊，这是只有暖暖才能给出的、最温柔也最有力的答案。', replyPose: 'photo_heart' },
              { label: '「过去的阴霾都会散去，现在的海风正朝着晴空吹呢。」', reply: '谢谢你，暖暖。站在阳光下的感觉，确实很好。', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'giovanni_3', title: '第三幕 · 晴空万里的折纸约定', scene: 'plaza',
        req: { giovanniCrane: 3 }, reward: { coins: 160 },
        summary: '多次放飞祈愿纸鹤后，收下乔万尼用纯金箔纹翱翔纸折成的纪念纸鹤。',
        lines: [
          L('giovanni', '这只用晨曦金纹纸折成的纸鹤，是我留在摊位最底层的珍藏。今天，我想把它交给最懂得珍惜愿望的人。', 'photo_heart', 'left'),
          L('momo', '哇，连翅膀尖上都泛着淡淡的暖光！', 'cheer', 'right'),
          {
            speaker: 'giovanni', pose: 'photo_greeting', side: 'left',
            text: '愿你无论走过多少风雨，心里那只纯白的纸鹤永远拥有迎风起飞的勇气。',
            choices: [
              { label: '「谢谢乔万尼，我会带着这份祝福继续前行！」', reply: '嗯，愿海湾的晴空永远眷顾你的旅途。', replyPose: 'photo_heart' },
              { label: '「也祝乔万尼的每一天都像纸鹤一样轻盈自在！」', reply: '哈哈，承你吉言，我们下次风起时再会。', replyPose: 'cheer' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'laila', group: 'visitor', npcId: 'laila', title: '取景框里的海湾纪事', subtitle: '莱拉 · 原作访客篇章（全3幕）',
    color: '#c98f4a', where: '花筑西侧暗房摊', loc: { x: -13.2, z: -9.5, zone: 'town', where: '莱拉' },
    desc: '戴着棕色软呢帽的直爽摄影师，带着相机、自拍杆与三脚架，替你定格小镇里不可复制的瞬间。',
    chapters: [
      {
        id: 'laila_1', title: '第一幕 · 软呢帽下的快门声', scene: 'flower',
        req: { quest: 1 }, reward: { coins: 70 },
        summary: '在挂满彩色相片的摊位前结识莱拉，听她传授「先交心、再按快门」的摄影守则。',
        lines: [
          L('laila', '咔嚓——别动！刚才那一缕阳光斜穿过树叶落在你发梢上的角度，简直是教科书级别的逆光！', 'work', 'left'),
          L('nikki', '哇，莱拉按快门的速度好快！身后绳子上夹着的，都是你在海湾拍下的照片吗？', 'photo_happy', 'right'),
          {
            speaker: 'laila', pose: 'photo_greeting', side: 'left',
            text: '没错！我走南闯北拍过不少名胜，但花愿镇最打动我的是这里的烟火气。暖暖，想不想拥有一台属于自己的相机？',
            choices: [
              { label: '「想！我想把每天换的新衣服和大家的笑脸都拍下来！」', reply: '哈哈，痛快！好穿搭就该留在胶片上，随时来我摊位挑家伙吧！', replyPose: 'cheer' },
              { label: '「莱拉觉得拍出好照片最重要的秘诀是什么？」', reply: '秘诀只有一个：心里真正在乎镜头对面的那个人。', replyPose: 'photo_salute' },
            ],
          },
        ],
      },
      {
        id: 'laila_2', title: '第二幕 · 定格光影的独家机位', scene: 'flower',
        req: { hasCamera: true }, reward: { coins: 110 },
        summary: '入手小镇相机后向莱拉请教构图，发掘海湾早晨、黄昏与夜晚的绝佳机位。',
        lines: [
          L('laila', '哟，看你挂着相机的架势，已经有几分专业摄影师的派头了嘛！最近拍到什么得意之作了吗？', 'photo_happy', 'left'),
          L('momo', '拍了十张里有八张都有本大喵抢镜的帅气侧脸！', 'cheer', 'right'),
          {
            speaker: 'laila', pose: 'idle', side: 'left',
            text: '哈哈，大喵抢镜也是一绝！如果配上自拍杆和三脚架，你还能把远处的风车、码头的大纸鹤全都收进同一张画幅里。',
            choices: [
              { label: '「还要再向莱拉多学几个好看的拍照姿势！」', reply: '没问题！不管是比心、转圈还是优雅提裙，我这儿全都有诀窍！', replyPose: 'cheer' },
              { label: '「下次我们一起去后山高坡拍日落晚霞吧！」', reply: '一言为定！黄昏的黄金十分钟，我们不见不散！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'laila_3', title: '第三幕 · 永不褪色的时光相册', scene: 'flower',
        req: { photoMaster: true }, reward: { coins: 160 },
        summary: '熟练掌握摄影道具与动作，与莱拉共同完成《花愿镇光影志》的封面合影。',
        lines: [
          L('laila', '三、二、一——咔嚓！太完美了！这张有暖暖、大喵和我同框的纪念照，就是我今年最满意的封神之作！', 'cheer', 'left'),
          L('nikki', '翻看相册的时候才发现，原来我们已经在这座小镇走过了这么多个日夜。', 'photo_heart', 'right'),
          {
            speaker: 'laila', pose: 'photo_salute', side: 'left',
            text: '时间会一直往前走，但只要翻开相册，那天的海风、花香和心跳就会一秒钟回到眼前。继续拍下去吧，大摄影师暖暖！',
            choices: [
              { label: '「嗯！下一本相册，我们还要装满更多奇妙的风景！」', reply: '哈哈，我的镜头和暗房随时为你敞开！', replyPose: 'cheer' },
              { label: '「谢谢莱拉替我们留住了所有闪闪发光的瞬间！」', reply: '这是我作为摄影师最大的荣幸！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
    ],
  },
];
