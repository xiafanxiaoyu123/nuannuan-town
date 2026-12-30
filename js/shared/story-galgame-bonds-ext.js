// 暖暖小镇 · 既有 56 个主线/居民/访客章节的跨角色客串互动、深层背景对白与第三分支扩充

const L = (speaker, text, pose = 'idle', side = null) => ({ speaker, text, pose, side });

// 为既有 56 个主线/居民/访客章节注入跨角色客串互动、深层背景对白与第三分支选项
export const CHAPTER_DEEP_EXTENSIONS = {
  // 主线 5 卷
  main_1: {
    guest: ['dada', 'man', 'he'],
    preLines: [
      L('he', '（扛着一袋新晒的草木灰从街角走来）哟，小满，这就是你和达达念叨了半个月的新邻居暖暖吧？後院那几垄荒地我已经先帮你们松过一遍土了！', 'wave', 'left'),
      L('man', '看吧暖暖，我就说镇上大家都盼着你们来！好几个邻居昨天就在往你们新屋窗台上摆迎客的风信子了。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「还没进家门就收到了这么多邻居的关照，心一下子就安定下来了。」', reply: '因为在花愿镇，新邻居就是新家人呀！', replyPose: 'photo_heart' },
  },
  main_2: {
    guest: ['man', 'nuo', 'shi'],
    preLines: [
      L('nuo', '（抱着一摞刚熨好的咖啡屋桌布跑进门）小满姐！你要的耐磨亚麻餐垫我锁好双层边啦！哇，暖暖今天帮工的身手也太利索了吧！', 'cheer', 'left'),
      L('shi', '（在窗外递进一罐海盐）这是今天早潮刚晒出来的粗海盐，给你们烤海盐杏仁曲奇用。', 'photo_salute', 'left'),
    ],
    extraChoice: { label: '「看着大家你送海盐、我缝桌布，才明白小镇的四家店原来是一体的。」', reply: '没错！缺了谁的一双手，海湾的烟火气都不算完整呢！', replyPose: 'cheer' },
  },
  main_3: {
    guest: ['xu', 'qi'],
    preLines: [
      L('qi', '（倚在花房门边轻轻拨弦）阿絮说得没错。以前大家各自怀着心事搬来海湾，像孤零零的音符；是暖暖来了之后，才把我们串成了和弦。', 'photo_greeting', 'left'),
      L('xu', '就连平时最怕生的我，现在每天早上推开花筑的木门，都会期待今天暖暖会穿什么样的衣服路过呢。', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「能被你们当作可以敞开心扉的知己，也是我最大的幸运。」', reply: '嗯，这株星愿铃兰开出的第一朵花，一定属于最温柔的暖暖。', replyPose: 'photo_heart' },
  },
  main_4: {
    guest: ['nonoy', 'man', 'giovanni'],
    preLines: [
      L('man', '诺诺伊的大纸鹤帮我们从花愿镇运来了最难买的耐火砖，乔万尼先生还替工地折了测风向的纸风车，麦香面包房真是集齐了两个小镇的心血！', 'cheer', 'left'),
      L('giovanni', '看着空地上立起梁柱，就像看着一张白纸被折出坚实的羽翼，让人打从心底生出希望。', 'photo_greeting', 'left'),
    ],
    extraChoice: { label: '「从花愿镇到海风岛，每一份善意都在这片屋檐下汇聚了。」', reply: '是呀！等面包房落成那天，大纸鹤要在屋顶盘旋三圈鸣笛庆祝！', replyPose: 'cheer' },
  },
  main_5: {
    guest: ['qi', 'man', 'shi', 'dada'],
    preLines: [
      L('dada', '暖暖快看！不止是镇上的大家，来花愿镇做客的几位老朋友也都带着灯笼聚到喷泉广场来了！', 'cheer', 'left'),
      L('shi', '今晚海面风平浪静，连外海的荧光鱼群都游到悠然钓场的栈桥下来听七弦弹琴了。', 'photo_salute', 'left'),
      L('man', '不管走过多少四季，今晚这桌热腾腾的团圆茶会，我们年年都要办下去！', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「把每个人的名字都写进星光里——这就是我们共同创造的奇迹海湾！」', reply: '听，十二道钟声与琴弦共鸣，星光喷泉为你升起了最高的水幕！', replyPose: 'cheer' },
  },

  // 小满 6 章
  man_1: {
    guest: ['man', 'shi'],
    preLines: [
      L('shi', '（推门进来取走保温壶）小满，早上的红糖姜茶谢了。这位就是新来的搭配师吧？小满从昨天起就把迎客曲奇烤了三炉，生怕不够酥。', 'idle', 'left'),
      L('man', '石头你少拆我台啦！我那是想让暖暖第一口就尝到海湾最好的黄油香气嘛！', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「既有棉花糖的甜，又有小满提前烘烤三炉的心意，这是满分热可可！」', reply: '嘿嘿，被暖暖尝出我的小秘密啦！以后每天都给你留专属马克杯！', replyPose: 'photo_heart' },
  },
  man_2: {
    guest: ['man', 'qi'],
    preLines: [
      L('qi', '（路过吧台窗口轻叩桌面）证明一下，小满的《甜味备忘录》半点不假——哪怕我半夜两点写歌写困了路过，窗台上也准有一杯温度刚好的百花蜜温奶。', 'photo_greeting', 'left'),
      L('man', '因为以前老家的烘焙坊拆迁那天，大家走得匆忙，连最后一炉面包都没来得及分完……所以我发过誓，在我的店里，绝不让任何一个朋友带着冷意离开。', 'idle', 'left'),
    ],
    extraChoice: { label: '「原来小满的甜食里，藏着不愿让任何人孤单的温柔执念。」', reply: '暖暖……被你看穿啦。只要大家吃得开心，我心里那座老石窑就还在燃烧！', replyPose: 'photo_heart' },
  },
  man_3: {
    guest: ['man', 'xu'],
    preLines: [
      L('xu', '（捧着一瓶新鲜薄荷与食用三色堇赶来）小满，看你今天客流这么大，我送些刚摘的香草叶过来给你点缀饮品，闻着也能舒缓一下紧绷的神经。', 'photo_greeting', 'left'),
      L('man', '阿絮真是我的救星！每次我忙得手忙脚乱，闻到阿絮送来的花草香，心跳就能重新稳下来！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「有阿絮的花草香助阵，再加上我们的默契，今天就是传奇营业日！」', reply: '没错！等忙完这一阵，我做三色堇奶冻请暖暖和阿絮吃！', replyPose: 'cheer' },
  },
  man_4: {
    guest: ['man', 'he'],
    preLines: [
      L('he', '（把一袋沉甸甸的有机全麦粉放在桌角）图纸上的石窑排烟口，我已经请钓场那位老师傅按海湾常年风向校准过角度了。至于面粉——晴风菜园最好的向阳田全给你留着。', 'photo_salute', 'left'),
      L('man', '你们……明明我还没正式开口求助，你们怎么连风向和麦田都替我算好啦！', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「因为平时小满总是第一个照顾大家，现在轮到全镇托举你的梦想了！」', reply: '呜……我一定、一定会烤出让整座花愿镇骄傲的面包！', replyPose: 'photo_heart' },
  },
  man_5: {
    guest: ['man', 'nuo'],
    preLines: [
      L('nuo', '（揉着惺忪睡眼推门进来，递上一件绣着金麦穗的厨师围裙）小满姐、暖暖！这是我连夜用防火亚麻布缝的主理人战袍，祝第一炉试烤旗开得胜！', 'cheer', 'left'),
      L('man', '连围裙口袋都按我放刮刀和温度计的习惯做了双层加固……小桃，暖暖，你们太宠我了！', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「穿上小桃缝的麦穗战袍，今天这一炉面包一定有奇想加持！」', reply: '嗯！感觉全身都充满了力量，看我的黄金揉面手！', replyPose: 'cheer' },
  },
  man_6: {
    guest: ['man', 'he', 'qi'],
    preLines: [
      L('he', '这炉蜂蜜吐司用的麦粉，是我们顶着秋雨抢收下来的晚熟麦，韧性十足。', 'photo_greeting', 'left'),
      L('qi', '配着清晨第一缕阳光和咖啡香，连我的鲁特琴弦都染上焦糖味了。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「从孤身一人的小咖啡馆，到全镇围坐的面包工坊，小满做到了！」', reply: '是我们大家一起做到的！花愿镇的炉火，永远为每一个人温暖！', replyPose: 'photo_heart' },
  },

  // 青禾 6 章
  he_1: {
    guest: ['he', 'man'],
    preLines: [
      L('man', '（拎着两竹筒冰镇柠檬水走过田埂）青禾！别光顾着拉着暖暖聊泥土，先把水喝了！暖暖你别听他谦虚，这片原本全是碎石的荒坡，是他一镐头一镐头垦出来的。', 'wave', 'left'),
      L('he', '咳，小满你送水就送水，怎么把老底都抖出来了。土地实在，你流多少汗，它就还你多少绿意。', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「一镐头一镐头垦出来的沃土，难怪每一株幼苗都长得这么有精神！」', reply: '哈哈，暖暖眼光真准！来，这包最好的头茬种子归你了！', replyPose: 'cheer' },
  },
  he_2: {
    guest: ['he', 'shi'],
    preLines: [
      L('shi', '（路过篱笆外点头致意）青禾，刚从码头看潮回来，西边海面起了鱼鳞云，傍晚那场雨大概在戌时前后落下来。', 'idle', 'left'),
      L('he', '跟我看南瓜卷须算的时辰分毫不差！暖暖你看，在海湾种地，天上的云看纸鹤，海里的潮问钓场，地里的苗问我，三家合一比城里的精密仪器还准。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「农人与钓客的天气默契，比任何刻度表都更有生命力！」', reply: '说到了我心坎里！这才是人与天地和谐相处的乐趣。', replyPose: 'photo_heart' },
  },
  he_3: {
    guest: ['he', 'xu'],
    preLines: [
      L('xu', '（提着小花篮在田边种下一排万寿菊）青禾先生，这几株驱虫的香草我已经帮您补种在草莓垄边上了。暖暖也在呀，青禾先生平时虽然话不多，但每次给我的花房配土都筛得像细沙一样软呢。', 'photo_greeting', 'left'),
      L('he', '那是因为阿絮种的香草帮我的果蔬挡了大半虫害，礼尚往来嘛。', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「菜园与花房互相滋养，就像海湾里的大家互相扶持一样。」', reply: '是啊，在研究所里植物只是孤立的样本，在这里它们是彼此的邻居。', replyPose: 'photo_heart' },
  },
  he_4: {
    guest: ['he', 'shi'],
    preLines: [
      L('shi', '（冒雨扛来几根结实的船用防风桩）青禾！拿这几根老船木打进东北角当主桩，八级阵风都拔不动！', 'work', 'left'),
      L('he', '好家伙，连压舱的铁桦木桩都给我搬来了！谢了石头，等这批番茄红了，头一筐全送你码头下酒！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「有石头的老船木和我们的麻绳，今晚的菜园固若金汤！」', reply: '没错！风雨再大，也吹不散我们几个人的劲头！', replyPose: 'photo_salute' },
  },
  he_5: {
    guest: ['he', 'man', 'laila'],
    preLines: [
      L('laila', '（举着相机咔嚓连拍）老天爷，这么大一颗奇想星露果实，比大喵整只猫还要圆润！快快快，青禾、暖暖，站到田埂中间来合张影！', 'cheer', 'left'),
      L('man', '我已经闻到用它做果酱和果木欧包的绝妙香气了！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「这是土地与奇想共同赐予我们的勋章，大家一起入镜吧！」', reply: '哈哈，要是以前研究所的同事看见这张照片，下巴都要惊掉了！', replyPose: 'cheer' },
  },
  he_6: {
    guest: ['he', 'man', 'xu'],
    preLines: [
      L('xu', '我用金黄的麦穗和蓝色矢车菊编了丰收花环，挂在菜园木门上正好。', 'photo_heart', 'left'),
      L('man', '而我已经把烤盘预热好了，就等今天的新鲜果蔬进炉啦！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「春播、夏长、秋收、冬藏，有你们在，每一个季节都是最好的丰收季。」', reply: '说得好！只要这片土地还在呼吸，我们的故事就永远常青！', replyPose: 'photo_heart' },
  },

  // 阿絮 6 章
  xu_1: {
    guest: ['xu', 'nuo'],
    preLines: [
      L('nuo', '（从花架后探出脑袋）阿絮姐你别紧张呀！暖暖超级温柔的！我刚才还在跟暖暖夸你扎的浅紫色花束是全镇一绝呢！', 'cheer', 'left'),
      L('xu', '小桃……谢谢你替我解围。每次有小桃在旁边叽叽喳喳地说笑，我就没那么怕生了。', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「阿絮的花艺和你的声音一样轻柔舒服，完全不需要紧张哦。」', reply: '嗯……！听暖暖这么说，我手心里的汗都消下去了。', replyPose: 'photo_heart' },
  },
  xu_2: {
    guest: ['xu', 'man'],
    preLines: [
      L('man', '（捧着那束铃兰笑眯眯地走进来）阿絮，我就知道又是钓场那位让你送的花！你看花茎切口是标准的四十五度斜切，还绑了防水麻绳，除了你和他没别人这么细心啦！', 'photo_happy', 'left'),
      L('xu', '啊……这么快就被小满认出来了。大家明明心里都很关心对方，偏偏都要绕个弯子呢。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「因为通过阿絮的手包出来的花，会让每一份不好意思的关心变得更浪漫呀。」', reply: '原来我的笨嘴拙舌，也能成为帮大家传情的优点吗……真开心。', replyPose: 'photo_heart' },
  },
  xu_3: {
    guest: ['xu', 'he'],
    preLines: [
      L('he', '（送来一袋烘烤消毒过的松针土）阿絮，你要的微酸性腐殖土配好了，掺了三成海湾河沙，种室内盆栽最透气。', 'photo_greeting', 'left'),
      L('xu', '谢谢青禾先生！暖暖你看，花语小筑能养活这么多四季花卉，全靠青禾先生在土壤上帮我把关呢。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「青禾懂泥土的脾气，阿絮懂花朵的心事，你们真是最佳园艺拍档！」', reply: '嘿嘿，下次暖暖家里种盆栽，我们两个一起上门给你当顾问！', replyPose: 'cheer' },
  },
  xu_4: {
    guest: ['xu', 'qi'],
    preLines: [
      L('qi', '（在温室玻璃廊外撑着伞，轻轻拨动一段舒缓的泛音）夜雨声太急，会让敏感的夜开花朵受惊。我用琴声替你们把风雨声滤成摇篮曲吧。', 'photo_greeting', 'left'),
      L('xu', '是七弦先生的鲁特琴声……在琴声和暖暖的提灯守护下，月见草的花萼真的慢慢松开了！', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「有暖灯、有知己、还有窗外的夜曲，没有任何一朵花会错过这样的夜晚。」', reply: '这朵在雨夜与琴声中盛开的月见草，我一辈子都不会忘记。', replyPose: 'photo_heart' },
  },
  xu_5: {
    guest: ['xu', 'nuo'],
    preLines: [
      L('nuo', '这根香氛丝带的金银锁边是我帮阿絮姐缝的哦！阿絮姐在薰衣草露水里足足浸染了七次，香味能留一整年呢！', 'cheer', 'left'),
      L('xu', '因为是送给最重要的人，所以每一个步骤都想做到力所能及的最好。', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「融合了阿絮的花露与小桃的针脚，这是世界上最珍贵的知己绶带！」', reply: '只要暖暖喜欢，我所有的勇气都值了！', replyPose: 'cheer' },
  },
  xu_6: {
    guest: ['xu', 'laila'],
    preLines: [
      L('laila', '我替阿絮把每一株刚绽放时的鲜活模样也拍了微距彩照，贴在干花标本旁边，这样鲜花与干花就能在同一页纸上永远盛开了！', 'photo_salute', 'left'),
      L('xu', '谢谢莱拉小姐，也谢谢暖暖，让这本百花图谱变成了全镇共同的记忆。', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「曾经害怕与人交谈的女孩，如今用繁花连接了整座小镇的心。」', reply: '是暖暖牵着我的手走出花房，让我看见了这么广阔的晴空。', replyPose: 'photo_heart' },
  },
};

Object.assign(CHAPTER_DEEP_EXTENSIONS, {
  // 石头 6 章
  shi_1: {
    guest: ['shi', 'qi'],
    preLines: [
      L('qi', '（坐在不远处的缆桩上轻拨琴弦）别看石头冷着一张脸，刚才看到你们朝码头走过来，他特意把脚边滑溜的青苔铲干净了。', 'photo_happy', 'left'),
      L('shi', '七弦，你的琴弹得太响了，小心惊了我的鱼。……不过码头木板潮，走路确实得留神。', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「原来石头冷酷的外表下，是个会悄悄帮大家铲掉青苔的热心肠！」', reply: '咳……少听那弹琴的瞎说，专心看你的浮标！', replyPose: 'photo_shy' },
  },
  shi_2: {
    guest: ['shi', 'nonoy'],
    preLines: [
      L('nonoy', '（从停机坪方向跑来）石头先生！今天上午多亏您提前标出了海雾回旋区，我的大纸鹤才顺利绕开了侧风带！', 'wave', 'left'),
      L('shi', '举手之劳。海面上的波纹就是天空的镜子，只要看懂了浪花，天上的航线也就清楚了。', 'photo_salute', 'left'),
    ],
    extraChoice: { label: '「不仅守着海里的船，还护着天上的纸鹤，石头的笔记本简直是海湾护身符！」', reply: '只要能让大家平平安安出门、平平安安回家，记上几十年又何妨。', replyPose: 'photo_heart' },
  },
  shi_3: {
    guest: ['shi', 'man'],
    preLines: [
      L('man', '（提着食盒走上栈桥）每次石头聊起以前跑远洋商船的事，手腕就会不自觉地按着旧伤。来，刚烤好的海盐可颂，趁热吃！', 'photo_greeting', 'left'),
      L('shi', '你看，小满总是这样，连我什么时候手腕发酸都瞒不过她。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「远洋有远洋的壮阔，但花愿镇有愿意为你送热面包的家人。」', reply: '没错。为了这口热乎气，这辈子把锚抛在这儿，值了。', replyPose: 'photo_heart' },
  },
  shi_4: {
    guest: ['shi', 'laila'],
    preLines: [
      L('laila', '（在栈桥边架起相机对准海面）喂，石头！这次我不拍你的脸，专门拍你们两个把传说中的月光锦鲤拉出水面的高光瞬间，这总不犯规吧？', 'cheer', 'left'),
      L('shi', '哈，只要能把暖暖协助控线的英姿拍清楚，随你按多少下快门！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「有莱拉替我们见证，这条月光锦鲤的传奇一定会留在海湾历史里！」', reply: '那是自然！悠然钓场双人组的名号，今晚彻底打响了！', replyPose: 'cheer' },
  },
  shi_5: {
    guest: ['shi', 'xu'],
    preLines: [
      L('xu', '（轻轻递上一根编织紧密的防水青麻绳）石头先生，您雕的这枚浮木船锚，我帮您配了一条加了防潮蜂蜡的佩绳，暖暖戴在身上绝对不会磨皮肤。', 'photo_greeting', 'left'),
      L('shi', '还是阿絮想得周到。我只会动刀子雕木头，穿绳打结这种细活全靠她帮忙。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「石头亲手雕的船锚，配上阿絮编的防水佩绳，这份双倍的心意我收下啦！」', reply: '嗯，戴着它，无论走到哪片海域，悠然钓场都是你的后盾。', replyPose: 'photo_heart' },
  },
  shi_6: {
    guest: ['shi', 'qi', 'nonoy'],
    preLines: [
      L('nonoy', '从高空往下看，今天悠然钓场的海面像一块蓝宝石一样透亮！', 'cheer', 'left'),
      L('qi', '连海潮拍岸的声音都格外的从容，像是在为两位满载而归的钓客贺喜。', 'photo_greeting', 'left'),
    ],
    extraChoice: { label: '「以前石头一个人守着大海，以后我们所有人陪你一起听潮起潮落。」', reply: '好！有你们这群伙伴在，我这把老骨头还能再守望五十年！', replyPose: 'photo_salute' },
  },

  // 小桃 6 章
  nuo_1: {
    guest: ['nuo', 'xu'],
    preLines: [
      L('xu', '（微笑着从店里走出来）暖暖别介意，小桃从三天前听说你要来海湾，就已经把店里的彩色丝线按你的代表色重新排了一遍呢。', 'photo_happy', 'left'),
      L('nuo', '阿絮姐！！你怎么连这个都说出来啦，我的脸要烧成红苹果了！', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「原来小桃早就替我准备了彩虹一样的丝线，太让人感动了！」', reply: '嘿嘿，只要暖暖需要，全店最闪亮的丝线随时听候调遣！', replyPose: 'cheer' },
  },
  nuo_2: {
    guest: ['nuo', 'laila'],
    preLines: [
      L('laila', '（翻看小桃的速写本啧啧称奇）可以啊小桃！你这几张动态抓拍速写，把裙摆转圈时的空气感抓得比我的快门还准！', 'photo_salute', 'left'),
      L('nuo', '那是因为莱拉姐借我的街拍照片给了我超多参考！摄影和画画本来就是一家嘛！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「小桃的画笔加上莱拉的镜头，把我每一套衣服的灵魂都留住了！」', reply: '我们可是「暖暖美学研究双人组」，以后还要出精装画册呢！', replyPose: 'photo_heart' },
  },
  nuo_3: {
    guest: ['nuo', 'marques'],
    preLines: [
      L('marques', '（递过盒装的细号德国珠针与顶针）给你。蕾丝拼接真丝时不能用普通粗针，换这套0.5毫米的微头珠针配合暖暖教你的疏缝法，保证一针顺到底。', 'idle', 'left'),
      L('nuo', '小马尔克斯……！你刚才不是回摊位收货了吗，怎么还特意跑回来送针？', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「有我的疏缝技巧，加上小马尔克斯送的专业珠针，这道蕾丝边一定完美！」', reply: '唔……谢谢暖暖，也谢谢小马尔克斯！我今晚一定把它攻克下来！', replyPose: 'cheer' },
  },
  nuo_4: {
    guest: ['nuo', 'man', 'xu'],
    preLines: [
      L('man', '小桃给我改的这条新围裙，腰带系法既好看又不会在端咖啡时散开，客人们全都追着问是在哪儿订做的呢！', 'cheer', 'left'),
      L('xu', '我的刺绣蕾丝帽也在遮阳的同时特别透气，小桃现在的设计越来越懂得体贴穿衣人了。', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「既保留了天马行空的少女心，又兼顾了大家的日常需要，这才是大设计师！」', reply: '听到大家穿得舒服又开心，比我自己穿上新礼服还要满足百倍！', replyPose: 'photo_heart' },
  },
  nuo_5: {
    guest: ['nuo', 'dada'],
    preLines: [
      L('dada', '我作证！上次我把小桃缝的改良版蝴蝶结发回花愿镇搭配师协会，好几个前辈都在打听这位海湾新星是谁呢！', 'cheer', 'left'),
      L('nuo', '天呐，搭配师协会的前辈？！我的心跳要突破每分钟两百下了！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「因为小桃每一针都缝进了热爱，奇想力自然会替你说话。」', reply: '嗯！我会带着暖暖的鼓励，向着真正的服装大师全速前进！', replyPose: 'photo_salute' },
  },
  nuo_6: {
    guest: ['nuo', 'marques', 'xu'],
    preLines: [
      L('marques', '这件海湾纪念礼服的内部胸衬结构，连我爷爷看了图纸都连声称赞，说后生可畏。', 'photo_salute', 'left'),
      L('xu', '裙摆上的星光兰花染，也在晨光里呈现出最纯净的色彩了。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「从躲在布匹后的小迷妹，到领衔海湾高定的主设计师，为你骄傲，小桃！」', reply: '呜哇——不管以后成为多厉害的大师，我永远是暖暖的头号挚友兼专属裁缝！', replyPose: 'photo_heart' },
  },

  // 七弦 6 章
  qi_1: {
    guest: ['qi', 'man'],
    preLines: [
      L('man', '（端着托盘从广场边路过）暖暖你别看七弦现在一副优雅诗人的派头，每天早上咖啡屋没开门的时候，他困得连琴盒都能拿倒呢！', 'photo_happy', 'left'),
      L('qi', '咳咳，小满主理人，给吟游诗人留一点神秘感好不好？我的灵魂只有在星光和泉水声里才会彻底苏醒嘛。', 'photo_shy', 'left'),
    ],
    extraChoice: { label: '「白天犯迷糊、夜晚弹星光，这样的反差反而让七弦更亲切了呢！」', reply: '哈哈，看来我在暖暖面前是彻底装不成高冷诗人了。', replyPose: 'cheer' },
  },
  qi_2: {
    guest: ['qi', 'giovanni'],
    preLines: [
      L('giovanni', '（站在喷泉西侧静静聆听）百年前的居民把奇想星捧在泉眼，百年后的我们用纸鹤与琴声守望心愿……七弦先生讲的古事，总让人觉得时光从未割裂。', 'photo_greeting', 'left'),
      L('qi', '因为只要许愿的人心怀真诚，百年前的星光和今晚的月色本就是同一束光。', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「乔万尼的纸鹤飞向天空，七弦的琴声守在池畔，愿望无论高低都有人接住。」', reply: '说得太美了，这一句我一定要原封不动写进今晚的副歌里。', replyPose: 'photo_heart' },
  },
  qi_3: {
    guest: ['qi', 'shi'],
    preLines: [
      L('shi', '（在山坡下巡夜经过，举起提灯晃了晃）七弦，夜里山风凉，别光顾着弹琴忘了披外套。暖暖也在？那我就放心去面包房那边巡视了。', 'photo_salute', 'left'),
      L('qi', '放心吧石头船长！你看，这座小镇连巡夜的脚步声都是三拍子的温柔节奏。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「有石头在山下巡夜，有七弦在山坡弹琴，海湾的夜晚比白天还要安心。」', reply: '是啊，这就是为什么我走遍了那么多繁华城邦，最后却甘愿停在这座小海湾。', replyPose: 'photo_heart' },
  },
  qi_4: {
    guest: ['qi', 'xu', 'nuo'],
    preLines: [
      L('xu', '被露水打湿的古旧羊皮谱纸，我已经用吸潮花草纸一点点压平烘干了，字迹一点都没晕开。', 'photo_greeting', 'left'),
      L('nuo', '散开的谱册装订线我也用金银丝线重新锁好啦！七弦哥哥只管安心和暖暖谱曲吧！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「阿絮救回了纸页，小桃锁好了书脊，这首《海湾摇篮曲》凝聚了大家的心意！」', reply: '没错，这是一首由整座小镇共同修复、共同续写的传世之曲。', replyPose: 'cheer' },
  },
  qi_5: {
    guest: ['qi', 'giovanni'],
    preLines: [
      L('giovanni', '原来「七弦」的第七根弦，指的是听歌之人的心弦……难怪我每次听你弹琴，心底那些紧绷的折痕都会慢慢松开。', 'photo_heart', 'left'),
      L('qi', '知音不在多，能听懂弦外之音的，哪怕只有一两位，也足以抵过万人喝彩了。', 'photo_greeting', 'left'),
    ],
    extraChoice: { label: '「这枚银星拨片我一定贴身收好，随时准备与你的第七根弦共鸣！」', reply: '只要暖暖在台下，我的每一个音符都为你而鸣。', replyPose: 'photo_heart' },
  },
  qi_6: {
    guest: ['qi', 'man', 'shi', 'xu'],
    preLines: [
      L('man', '今晚全镇的灯火都跟着七弦的节拍一起一伏，连咖啡屋窗台的风铃都在合奏呢！', 'cheer', 'left'),
      L('xu', '花房里的夜来香也在这一刻全都盛开了，满街都是星光与花香。', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「流浪的诗人终于找到了永恒的舞台，而花愿镇拥有了最美的灵魂乐章。」', reply: '谢谢你，暖暖。只要这片海湾还在，我的歌就会陪伴你们岁岁年年。', replyPose: 'photo_heart' },
  },

  // 访客 15 幕（达达、诺诺伊、小马尔克斯、乔万尼、莱拉）
  dada_1: {
    guest: ['dada', 'man'],
    preLines: [
      L('man', '达达每次来海湾，离喷泉还有五十米远就能听见她清脆的笑声！我已经把你最爱的双倍焦糖杏仁曲奇装好盒啦！', 'cheer', 'left'),
      L('dada', '嘿嘿，知我者小满也！每次回花愿镇协会汇报工作，全靠小满的曲奇帮我犒劳加班的同事们！', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「原来达达和小满早就建立了『双镇甜点外交』呀！」', reply: '那当然！美食与漂亮衣服，可是连接两座小镇最坚固的桥梁！', replyPose: 'cheer' },
  },
  dada_2: {
    guest: ['dada', 'laila'],
    preLines: [
      L('laila', '达达，你要的最新一期海湾驻地纪行照片我已经洗出来了，尤其是暖暖在街角帮大家忙活的抓拍，张张都是神图。', 'photo_salute', 'left'),
      L('dada', '太棒啦莱拉！配上我的满星好评文案，发回总部绝对能拿今年的优秀分部大奖！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「有达达的妙笔和莱拉的镜头，花愿镇的故事一定能传遍奇迹大陆！」', reply: '哼哼，下个月估计全大陆的搭配师都要排着队想来海湾度假啦！', replyPose: 'cheer' },
  },
  dada_3: {
    guest: ['dada', 'nonoy', 'man'],
    preLines: [
      L('nonoy', '达达姐，连接花愿镇与海湾的定期纸鹤航班已经彻底稳固，以后协会的信件和物资当天就能往返！', 'photo_salute', 'left'),
      L('man', '麦香面包房的联名下午茶专席也随时为协会的伙伴们留着！', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「从一封邀请信到双镇同心，谢谢达达为我们推开了这扇大门！」', reply: '是暖暖用行动证明了奇想无处不在！我为你骄傲，首席驻地搭配师！', replyPose: 'photo_heart' },
  },
  nonoy_1: {
    guest: ['nonoy', 'shi'],
    preLines: [
      L('shi', '（拎着工具箱走来）小姑娘，刚才大纸鹤降落时刮擦到的木栈板我已经修好了。海湾东侧午后有上升旋风，下次进港记得提前压低左翼。', 'idle', 'left'),
      L('nonoy', '啊，您就是寄手绘水文图给我的石头先生吧！太感谢您的提醒了，我马上记进飞行手册第一页！', 'photo_salute', 'left'),
    ],
    extraChoice: { label: '「有石头先生的水文经验和我们的搜寻小队，大纸鹤一定很快就能修好！」', reply: '嗯！刚降落就能遇到这么可靠的前辈和朋友，我的心彻底放回肚子里了！', replyPose: 'cheer' },
  },
  nonoy_2: {
    guest: ['nonoy', 'giovanni'],
    preLines: [
      L('giovanni', '（递上两卷特制的防潮金纹翱翔纸）诺诺伊，海湾空气湿度大，用这种浸过松脂露的翱翔纸替补尾翼折痕，哪怕穿过雨云也不会变软。', 'photo_greeting', 'left'),
      L('nonoy', '谢谢乔万尼先生！这下大纸鹤不仅找回了齿轮，连翅膀都比以前更结实了！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「齿轮咬合紧密，羽翼迎风舒展，我们一起飞上晴空吧！」', reply: '坐稳啦暖暖、大喵！目标——花愿镇最高的那朵云彩！', replyPose: 'cheer' },
  },
  nonoy_3: {
    guest: ['nonoy', 'xu', 'man'],
    preLines: [
      L('xu', '诺诺伊小姐的新屋窗台，我送了两盆耐风的星愿铃兰过去，夜里还会泛起淡淡的微光为纸鹤引航呢。', 'photo_heart', 'left'),
      L('man', '乔迁茶会的草莓舒芙蕾我也烤好端过来啦！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「有纸鹤风铃、引航花和热腾腾的甜点，这里就是最温暖的家！」', reply: '呜……被大家这么温柔地包围着，我这辈子都舍不得飞走啦！', replyPose: 'photo_heart' },
  },
  marques_1: {
    guest: ['marques', 'nuo'],
    preLines: [
      L('nuo', '（躲在衣架旁偷偷拿软尺比划）哇，这就是花愿镇马尔克斯老字号的双排扣风衣版型吗？肩线的立裁弧度好利落呀！', 'idle', 'left'),
      L('marques', '咦，这位是星梦裁缝铺的小桃吧？不用躲着看，你想研究哪件的版型，我直接拿下来给你看内衬走线。', 'photo_greeting', 'left'),
    ],
    extraChoice: { label: '「小马尔克斯大方又真诚，和小桃一起交流一定能碰撞出新火花！」', reply: '哈哈，我也正想向海湾本地的裁缝请教防海风面料的处理诀窍呢！', replyPose: 'photo_happy' },
  },
  marques_2: {
    guest: ['marques', 'nuo', 'xu'],
    preLines: [
      L('nuo', '小马尔克斯！我照着你说的把斜裁领口改成了双层暗缝，再去海风里跑了一圈，真的半点都没变形！', 'cheer', 'left'),
      L('xu', '而且小马尔克斯先生挑的亚麻布料，吸饱了阳光之后有股特别安心的植物清香呢。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「老字号的扎实功底加上年轻人的开阔眼界，爷爷一定会为你骄傲的。」', reply: '谢谢暖暖！这次海湾之行，让我真正找到了属于我这一代人的店长之道。', replyPose: 'photo_heart' },
  },
  marques_3: {
    guest: ['marques', 'nuo', 'dada'],
    preLines: [
      L('dada', '我已经把马尔克斯服装店与星梦裁缝铺的联名企划报给协会周刊了，预订量直接爆表啦！', 'cheer', 'left'),
      L('nuo', '小马尔克斯，下一季的新品比拼我可不会输给你哦！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「看着两位年轻设计师并肩成长，我们的衣橱也迎来了最好的黄金时代！」', reply: '不管走出多远，暖暖永远是我们最重要、最闪耀的首席缪斯！', replyPose: 'photo_salute' },
  },
  giovanni_1: {
    guest: ['giovanni', 'xu'],
    preLines: [
      L('xu', '（轻轻放下一小束晒干的白色满天星）乔万尼先生，如果您折纸鹤时需要压花的点缀，请随时取用。您折纸时专注又安宁的神情，让喷泉边的风都变柔和了。', 'photo_greeting', 'left'),
      L('giovanni', '谢谢你，阿絮小姐。在这样不带任何偏见与喧哗的小镇里，连呼吸都变得格外轻松。', 'photo_heart', 'left'),
    ],
    extraChoice: { label: '「在这里，每一双手创造的美好都会被温柔以待。」', reply: '是啊……暖暖和这座海湾，给了我重新拿起翱翔纸的勇气。', replyPose: 'photo_heart' },
  },
  giovanni_2: {
    guest: ['giovanni', 'qi'],
    preLines: [
      L('qi', '（走过喷泉池畔，微笑颔首）乔万尼，今天你折的那只纸鹤，翅尖比上周抬高了两分——看来昨晚高坡上的夜风，已经吹散你心里的阴云了。', 'photo_greeting', 'left'),
      L('giovanni', '多亏了七弦先生昨晚那首曲子。当一个人不再逃避过去的裂痕，手里的纸才会真正听话。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「脚踏实地走好今天的每一步，就是对过去最好的回答。」', reply: '我会记住这句话的，暖暖。愿每一只从我手中飞出的纸鹤，只载祝福，不载阴霾。', replyPose: 'photo_heart' },
  },
  giovanni_3: {
    guest: ['giovanni', 'nonoy', 'qi'],
    preLines: [
      L('nonoy', '乔万尼先生！您教我的风鸣折法已经在所有领航纸鹤上普及了，大家都说那是天空里最让人安心的声音！', 'cheer', 'left'),
      L('qi', '今晚的夜曲，我也特意为你的金箔纸鹤留了一段独奏。', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「曾经折翼的旅人，如今成了守护千百个心愿的引航人。」', reply: '谢谢你们愿意陪我等天亮。这片晴空，是我们所有人共同的归宿。', replyPose: 'photo_heart' },
  },
  laila_1: {
    guest: ['laila', 'nuo'],
    preLines: [
      L('nuo', '（捧着新缝的软垫相机带跑过来）莱拉姐！你上次说背重相机肩膀疼，我用双层羊毛毡给你缝了条减压背带，上面还绣了小胶卷图案哦！', 'cheer', 'left'),
      L('laila', '哇，这针脚又密又软！谢啦小桃，作为回礼，明天你们裁缝铺的新品街拍我全包了！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「莱拉用镜头记录大家的美好，大家也用双手呵护着莱拉呢！」', reply: '哈哈，这就是我为什么一到花愿镇就舍不得走的原因！', replyPose: 'photo_heart' },
  },
  laila_2: {
    guest: ['laila', 'shi'],
    preLines: [
      L('shi', '（路过摊位前停步）莱拉，傍晚五点半前后，南岸灯塔和栈桥会有一道持续十分钟的霞光走廊，带暖暖去那儿拍，光线最好。', 'idle', 'left'),
      L('laila', '哟，连最不爱拍照的石头老兄都主动给我报独家机位了？看来我那三天海风没白吹嘛！', 'photo_happy', 'left'),
    ],
    extraChoice: { label: '「连石头都被莱拉的真诚打动了，黄金十分钟的霞光我们绝对不能错过！」', reply: '走着！带上三脚架，我们去把海湾最美的晚霞装进相册！', replyPose: 'cheer' },
  },
  laila_3: {
    guest: ['laila', 'dada', 'xu'],
    preLines: [
      L('xu', '我用干花和亚麻布替这本《花愿镇光影志》做了手工压花封皮，摸起来会有阳光晒过花瓣的质感。', 'photo_heart', 'left'),
      L('dada', '而我已经把这本相册列为协会总部年度最受瞩目的珍藏特刊啦！', 'cheer', 'left'),
    ],
    extraChoice: { label: '「每一张照片背后都是一段滚烫的羁绊，谢谢莱拉替我们定格时光！」', reply: '只要你们的故事还在继续，我的胶卷就永远不会拍完！', replyPose: 'photo_salute' },
  },
});

// 将跨角色客串、深层对白与第三分支幂等注入既有剧本中
export function applyStoryDeepening(arcs) {
  for (const arc of arcs) {
    const castSet = new Set(arc.cast || [arc.npcId].filter(Boolean));
    for (const ch of arc.chapters || []) {
      const ext = CHAPTER_DEEP_EXTENSIONS[ch.id];
      if (ext && !ch._deepened) {
        ch._deepened = true;
        if (ext.guest) {
          ch.cast = Array.from(new Set([arc.npcId, ...ext.guest].filter(Boolean)));
          ext.guest.forEach((g) => castSet.add(g));
        }
        const choiceIdx = ch.lines.findIndex((l) => Array.isArray(l.choices) && l.choices.length > 0);
        if (choiceIdx >= 0) {
          if (ext.extraChoice && ch.lines[choiceIdx].choices.length < 3) {
            ch.lines[choiceIdx].choices.push(ext.extraChoice);
          }
          if (Array.isArray(ext.preLines) && ext.preLines.length) {
            ch.lines.splice(choiceIdx, 0, ...ext.preLines);
          }
        } else if (Array.isArray(ext.preLines) && ext.preLines.length) {
          ch.lines.push(...ext.preLines);
        }
      }
      if (!ch._postChecked) {
        ch._postChecked = true;
        if (ch.lines.length < 6) {
          ch.lines.push(
            L('nikki', `把今天在「${ch.title.split('·')[1]?.trim() || ch.title}」里的每一句真心话都记进手账，小镇的羁绊又深了一分呢。`, 'photo_heart', 'right')
          );
        }
      }
      for (const l of ch.lines || []) {
        if (l.speaker && l.speaker !== 'nikki' && l.speaker !== 'momo') {
          castSet.add(l.speaker);
        }
      }
      if (!ch.cast) {
        ch.cast = Array.from(new Set(
          (ch.lines || [])
            .map((l) => l.speaker)
            .filter((s) => s && s !== 'nikki' && s !== 'momo')
        ));
      }
    }
    arc.cast = Array.from(castSet);
  }
  return arcs;
}
