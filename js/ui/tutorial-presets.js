// 面板首次引导在原弹窗内展示；原DOM保持连接和监听，完成后恢复。
export const PANEL_TUTORIALS = [
  ['.photo-shop','photoShop'],['.companion-panel','companion'],['.community-panel','community'],
  ['.piano-player','piano'],['.arch','visitors'],['.fortune','fun'],['.ach','achievements'],['.tasks','tasks'],
  ['.calendar-panel','calendar'],['.save-transfer','save'],['.controls-settings','controls'],
  ['.performance-settings','performance'],['.decor-plans','layouts'],['.home-reading','furniture'],
  ['.daily','daily'],['.book','book'],['.build','project'],['.fest','festival'],
  ['.res-hub,.res-panel','residents'],['.visit','visits'],['.milepanel','milestones'],
  ['.recycle','recycle'],['.home','expansion'],['.req','req'],['.settings','settings'],['.cn','visitors'],
];

// ── 教程展现分流：不方便通过剧情展示的键位/数值/系统细则节点保留「文字讲解」，其余全部升级为「剧情交互 + 实景/舞台镜头语言」 ──
export const TEXT_ONLY_TUTORIALS = new Set([
  'settings', 'controls', 'performance', 'save', 'camera',
  'partitions', 'levels', 'endless', 'piano',
  'springWreath', 'summerDrum', 'harvestBasket', 'winterSnowman',
]);

export const MENTORS = {
  dada: { id: 'dada', name: '达达', role: '搭配师协会接待员', color: '#f28b50' },
  man: { id: 'man', name: '小满', role: '甜心烘焙师', color: '#ff85a8' },
  he: { id: 'he', name: '青禾', role: '温室花匠', color: '#5fae72' },
  xu: { id: 'xu', name: '阿絮', role: '星梦织造师', color: '#a884f3' },
  shi: { id: 'shi', name: '石头', role: '听浪守望人', color: '#5b9bd5' },
  nuo: { id: 'nuo', name: '小桃', role: '元气邻家少女', color: '#ff9ebb' },
  qi: { id: 'qi', name: '七弦', role: '吟游琴师', color: '#5ec2b7' },
  marques: { id: 'marques', name: '小马尔克斯', role: '服装店少东家', color: '#e6a23c' },
  laila: { id: 'laila', name: '纪实摄影师', color: '#d48265' },
  nonoy: { id: 'nonoy', name: '诺诺伊', role: '愿望管理处见习生', color: '#7986cb' },
};

export const DEFAULT_SHOT_TEMPLATES = [
  { code: 'wide_establish', label: '🎥 远景俯瞰 · 环岛全景建立', off: [-9, 13, 14], lookOff: [0, 1.1, 0] },
  { code: 'pan_focus', label: '🎥 中景横移 · 动线跟拍聚焦', off: [8, 8.5, 11], lookOff: [0.5, 1.2, -1] },
  { code: 'zoom_in', label: '🎥 推镜特写 · 交互焦点定格', off: [-3.8, 5.2, 7.2], lookOff: [0, 1.3, 0] },
  { code: 'hero_orbit', label: '🎥 仰角环绕 · 暖暖与大喵同框', off: [4.8, 4.6, 8.2], lookOff: [0, 1.2, 0] },
  { code: 'wide_close', label: '🎥 拉镜远景 · 街区动线收束', off: [0, 11.5, 13.5], lookOff: [0, 1.1, 0] },
];

export const STORY_DIRECTOR_PRESETS = {
  welcome: {
    mentor: 'dada',
    arcLink: { arcId: 'main', chIdx: 0 },
    shots: [
      { code: 'wide_establish', label: '🎥 远景俯瞰 · 西侧暖暖小屋门前', zone: 'town', pos: [-24, 13, 14], look: [-20, 1.3, -5.6] },
      { code: 'pan_focus', label: '🎥 横移巡礼 · 北街咖啡/花店/裁缝与南岸钓场', zone: 'town', pos: [5, 16.5, 11.5], look: [5, 1.5, -12.5] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 甜心咖啡屋与搭配小屋街角', zone: 'town', pos: [12, 10.5, 8.5], look: [8, 1.5, -7] },
      { code: 'hero_orbit', label: '🎥 焦点定格 · 中央星光喷泉广场', zone: 'town', pos: [6, 8.5, 16.5], look: [6, 1.6, 4] },
    ],
    leads: [
      '欢迎来花愿镇！身后的小屋是我们的第一站。',
      { key:'用 WASD 或点地面走路，靠近目标按 E 互动。', touch:'推摇杆或点地面走路，靠近目标再点提示条互动。' },
      '点任务栏选目标，再点金色箭头就能自动走过去。',
      '路上遇到街坊可以打个招呼。点头像，去「成就」领奖。',
    ],
    choices: [
      { label:'刚到镇上先去哪儿？', reply:'手账里有四条路线，挑一条喜欢的，走到一半也能换。' },
      { label:'我的家在哪儿？', reply:'西边粉色屋顶的小屋就是你的。穿过后门就能到菜园。' },
    ],
  },
  house: {
    mentor: 'nuo',
    arcLink: { arcId: 'main_tutorial', chIdx: 6 },
    shots: [
      { code: 'wide_establish', label: '🎥 室内全景 · 俯瞰暖暖的温馨小屋', zone: 'house', pos: [500, 15.5, 13.5], look: [500, 0.4, -1.5] }, // 拉高拉远，整间屋都入镜
      { code: 'pan_focus', label: '🎥 左右摇镜 · 左墙大衣橱与右墙房屋蓝图', zone: 'house', pos: [500, 7.2, 6.5], look: [492, 1.5, -1] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 正北方通往后院的绿色木门', zone: 'house', pos: [500, 5.4, 3.8], look: [500, 1.5, -6.6] },
    ],
    leads: [
      '点「装修」，挑一件家具，再选格子放下。',
      '衣橱能换衣服，蓝图可以扩建。穿过绿色后门就是后院。',
      '退出装修，走到椅子旁坐坐。靠近书架还能翻一本书。',
    ],
    choices: [
      { label:'我想去菜园。', reply:'穿过后门去后院。要回小镇，就从另一边的前门出去。' },
      { label:'手头不宽裕，怎么布置？', reply:'先用仓库里已有的家具，或者去院子里挑一段栅栏。' },
    ],
  },
  yard: {
    mentor: 'he',
    arcLink: { arcId: 'main_tutorial', chIdx: 1 },
    shots: [
      { code: 'wide_establish', label: '🎥 庭院航拍 · 晴风后院与西侧黑土菜地', zone: 'home', pos: [-496, 15.5, 9.5], look: [-502, 1.0, -5], anchor: { kind: 'plots', zone: 'home', at: [-512, -4] } },
      { code: 'pan_focus', label: '🎥 中景跟拍 · 小屋后门与西北角回收小铺', zone: 'home', pos: [-500, 8.2, 1.5], look: [-502, 1.4, -10.5], anchor: { kind: 'prop', prop: 'recycle', ids: ['recycle'], zone: 'home', at: [-503, -12] } },
      { code: 'zoom_in', label: '🎥 推镜特写 · 庭院扩建木牌与造景空地', zone: 'home', pos: [-488, 10.5, 6.5], look: [-494, 1.2, -4] },
    ],
    leads: [
      '走到空田边播种。收好的作物带到绿白棚顶的回收小铺。',
      '想去街上，先从后门进屋，再从前门出去。',
      '走近栅栏边的告示牌，先看清扩建范围和价格。',
    ],
    choices: [
      { label:'怎么回小镇？', reply:'先从小屋后门进屋，再从前门出去。金色箭头会带你找门。' },
      { label:'菜地能搬家吗？', reply:'先收完作物，再进「装修」挪动空田。记得留条能走的小路。' },
    ],
  },
  farm: {
    mentor: 'he',
    arcLink: { arcId: 'main_tutorial', chIdx: 1 },
    shots: [
      // 田地镜头以默认菜地中心 (-512,-4) 为基准，玩家挪过田会整体跟着平移
      { code: 'wide_establish', label: '🎥 田园建立 · 聚焦后院西侧开垦农田', zone: 'home', pos: [-510, 10.5, 6], look: [-512, 0.6, -4], anchor: { kind: 'plots', zone: 'home', at: [-512, -4] } },
      { code: 'pan_focus', label: '🎥 近景俯拍 · 底部种子栏切换与田垄落位', zone: 'home', pos: [-509, 7.6, 3.2], look: [-512, 0.6, -3.6], anchor: { kind: 'plots', zone: 'home', at: [-512, -4] } },
      { code: 'zoom_in', label: '🎥 推镜特写 · 蓝色水滴浇水与金色菱形采收', zone: 'home', pos: [-511.5, 5.2, 1.2], look: [-512.5, 0.7, -4.2], anchor: { kind: 'plots', zone: 'home', at: [-512, -4] } },
      { code: 'pan_focus', label: '🎥 动线摇镜 · 三格果树田与自动喷水器布局', zone: 'home', pos: [-495, 11.0, 4.5], look: [-498, 1.0, -4.5], anchor: { kind: 'decor', ids: ['orchard', 'sprinkler'], zone: 'home', at: [-498, -4.5] } },
      { code: 'wide_close', label: '🎥 跟拍收束 · 西北角回收小铺高价行情牌', zone: 'home', pos: [-501, 7.2, -3.5], look: [-503, 1.5, -12], anchor: { kind: 'prop', prop: 'recycle', ids: ['recycle'], zone: 'home', at: [-503, -12] } },
    ],
    leads: [
      { key:'走到空田边，按 E 播种。先用免费种子，用完才花噗灵。', touch:'走到空田边点「播种」。先用免费种子，用完才花噗灵。' },
      '想换一种？打开下方的种子栏，先看价格和生长时间。',
      '有蓝色水滴就能浇水催熟。作物按现实时间长，打工时也在长。',
      '要种苹果树，先摆一块果树田。附近的喷水器也能帮忙浇水。',
      '去回收小铺看谁在高价收购。别忘了留些做菜和交委托。',
    ],
    choices: [
      { label:'种什么合算？', reply:'樱桃萝卜长得快。先看种子价格和成熟时间，再挑想种的。' },
      { label:'水滴怎么不见了？', reply:'大喵也会帮忙浇水。田边已显示成熟时间，就先去干点别的吧。' },
    ],
  },
  giantCrops: {
    mentor: 'he',
    arcLink: { arcId: 'main_tutorial', chIdx: 3 },
    shots: [
      { code: 'zoom_in', label: '🎥 推镜特写 · 0.5% 奇想概率巨大南瓜/向日葵/玫瑰', zone: 'home', pos: [-503.5, 5.8, -1.2], look: [-504.5, 0.9, -6.2] },
      { code: 'pan_focus', label: '🎥 庭院跟拍 · 家园面板展示巨大作物与庭院造景', zone: 'home', pos: [-498, 8.8, 3.5], look: [-502, 1.0, -5.0] },
      { code: 'wide_close', label: '🎥 回收特写 · 西北角回收小铺 20 倍稀有收购价', zone: 'home', pos: [-501, 6.8, -3.8], look: [-503, 1.5, -12], anchor: { kind: 'prop', prop: 'recycle', ids: ['recycle'], zone: 'home', at: [-503, -12] } },
    ],
    leads: [
      '种南瓜、向日葵或玫瑰，偶尔能收获一棵特别大的。',
      '它会进装修仓库。摆在家里，或从家园面板带出去展示。',
      '舍得卖再去回收小铺。卖掉这一棵，仓库就会少一棵。',
    ],
    choices: [
      { label:'怎么带出去看看？', reply:'在家园里选「展示巨大作物」，回家再收起。展示不消耗库存。' },
      { label:'会一起卖掉吗？', reply:'它收在装修仓库里，和背包里的普通作物分开放。' },
    ],
  },
  recycle: {
    mentor: 'man',
    arcLink: { arcId: 'main_tutorial', chIdx: 4 },
    shots: [
      { code: 'zoom_in', label: '🎥 推镜特写 · 后院西北角回收小铺行情黑板', zone: 'home', pos: [-501, 6.8, -3.8], look: [-503, 1.5, -12], anchor: { kind: 'prop', prop: 'recycle', ids: ['recycle'], zone: 'home', at: [-503, -12] } },
      { code: 'pan_focus', label: '🎥 中景切镜 · 闲置家具半价回收与在用保护', zone: 'home', pos: [-498, 9.2, 2.0], look: [-502, 1.2, -9], anchor: { kind: 'prop', prop: 'recycle', ids: ['recycle'], zone: 'home', at: [-503, -12] } },
    ],
    leads: [
      '先看高价牌和要卖的数量。做菜或交委托要用的，记得留些。',
      '仓库里闲置的家具可以半价卖。还摆在院里的不会卖掉。',
    ],
    choices: [
      { label:'想留一点做菜。', reply:'选「每种留 2 份」只卖余量。有委托或备餐时，再核对要留多少。' },
      { label:'高价会持续多久？', reply:'按现实时间，每五分钟换一种。看倒计时，卖前确认总价。' },
    ],
  },
  wardrobe: {
    mentor: 'marques',
    arcLink: { arcId: 'main_tutorial', chIdx: 5 },
    shots: [
      { code: 'wide_establish', label: '🎥 东街巡礼 · 搭配小屋橱窗与衣橱试衣镜', zone: 'town', pos: [22, 9.5, 12.5], look: [22, 1.5, -1] },
      { code: 'pan_focus', label: '🎥 摇镜串联 · 四大店铺对应的甜美/清新/典雅/帅气', zone: 'town', pos: [8, 14.0, 9.0], look: [5, 1.5, -12] },
      { code: 'zoom_in', label: '🎥 特写定格 · 上班方案自动换装与套装收集', zone: 'town', pos: [20, 6.8, 8.2], look: [22, 1.5, 1.5] },
      { code: 'hero_orbit', label: '🎥 双人同框 · 上班穿搭预设与顶部暖暖/大喵切换', zone: 'town', pos: [21, 7.5, 10.5], look: [22, 1.4, 0.5] },
    ],
    stageShots: [
      { code: 'wide_establish', label: '🎥 试衣台全景 · 四维风格（甜美/清新/典雅/帅气）检视', pos: [-1.1, 2.3, 9.6], look: [0, 1.5, 0] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 五件同风格穿搭最高 +30% 营业加成', pos: [0.85, 2.35, 8.1], look: [0, 1.7, 0] },
      { code: 'pan_focus', label: '🎥 摇镜跟拍 · 原作套装廓形与混搭细节展示', pos: [-0.75, 1.95, 8.8], look: [0, 1.4, 0] },
      { code: 'hero_orbit', label: '🎥 搭档同框 · 上班自动换装方案与顶部「暖暖 / 大喵」切换钮', pos: [0.65, 2.15, 10.2], look: [0.6, 1.35, 0.2] },
    ],
    leads: [
      '先选部位，再挑喜欢的单品。试穿看效果，买之前先看价格。',
      '去店里打工时，穿对店铺偏爱的风格能多赚噗灵。',
      '不同套装也能混搭。试试保留衣裙，只换头饰和鞋。',
      '在「上班方案」里存好搭配。想给搭档换斗篷，就点「大喵」。',
    ],
    choices: [
      { label:'我只是想试穿。', reply:'先看上身效果。没买的还不属于你，可以取消试穿，换回原来那身。' },
      { label:'怎么搭配更划算？', reply:'先筛「已拥有」找合适的。头饰也算一件，不必买整套。' },
    ],
  },
  momo: {
    mentor: 'nuo',
    arcLink: { arcId: 'main_tutorial', chIdx: 5 },
    shots: [
      { code: 'zoom_in', label: '🎥 推镜特写 · 搭配小屋大喵斗篷专柜与试穿台', zone: 'town', pos: [21, 6.8, 9.5], look: [22, 1.4, 0.5] },
      { code: 'hero_orbit', label: '🎥 环绕检视 · 大喵新斗篷小镇跟拍与后院巡逻', zone: 'town', pos: [19, 7.5, 11.0], look: [22, 1.4, 0.0] },
    ],
    stageShots: [
      { code: 'zoom_in', label: '🎥 推镜特写 · 大喵专属斗篷试穿与款式预览', pos: [1.5, 1.8, 7.6], look: [1.8, 1.0, 0.8] },
      { code: 'hero_orbit', label: '🎥 环绕检视 · 360° 正背面旋转与小镇同步穿戴', pos: [0.8, 2.0, 9.2], look: [1.2, 1.1, 0.5] },
    ],
    leads: [
      '在衣橱顶上选「大喵」。经典黄斗篷免费，其他款能先试穿。',
      '拖动画面转一圈，看看背面。选好以后，带大喵上街吧。',
    ],
    choices: [
      { label:'只是试穿会花钱吗？', reply:'不会。看清款式和价格，点购买才会用噗灵。' },
      { label:'会换掉我的穿搭吗？', reply:'不会。斗篷只给大喵穿，你的上班方案也会留着。' },
    ],
  },
  decor: {
    mentor: 'nuo',
    arcLink: { arcId: 'main_tutorial', chIdx: 6 },
    shots: [
      { code: 'wide_establish', label: '🎥 室内俯瞰 · 家具落位网格、R 键旋转与连续放置', zone: 'house', pos: [500, 12.2, 10.5], look: [500, 1.0, 0] },
      { code: 'pan_focus', label: '🎥 地面特写 · 木地板/石板路连续整片铺设', zone: 'house', pos: [496, 9.5, 8.5], look: [500, 0.5, -1] },
      { code: 'hero_orbit', label: '🎥 视角巡礼 · 转换视角旋转/平移/俯视对齐死角', zone: 'house', pos: [504, 10.8, 9.0], look: [500, 1.2, 0] },
      { code: 'zoom_in', label: '🎥 动线聚焦 · 直接拖拽移位与整理家具回收', zone: 'house', pos: [498, 8.2, 7.2], look: [501, 1.0, -1.5] },
      { code: 'wide_close', label: '🎥 全景定格 · 30 步撤销与 3 套布局方案切换', zone: 'house', pos: [500, 13.0, 11.5], look: [500, 1.2, -0.5] },
    ],
    leads: [
      { key:'选家具再点格子，R 键转向。完成装修前先核对费用。', touch:'先选家具，再点格子摆放。完成装修前先核对费用。' },
      '切到「地面」选材质。开启连续放置，就能拖着铺一整条路。',
      '开「转换视角」，用俯视看齐边角，再点「完成视角」。',
      '手里没有选中物品时，按住家具拖动就能挪位置。',
      '屋里和后院各能存三套布局。离开装修前，还能撤销上一步。',
    ],
    choices: [
      { label:'摆错了怎么办？', reply:'还没退出时点「撤销上一步」。卖掉或离开装修前，先检查一遍。' },
      { label:'怎样少花噗灵？', reply:'先在仓库里找找。旧家具收起来，下次摆出不用再买。' },
    ],
  },
  decorCamera: {
    mentor: 'laila',
    arcLink: { arcId: 'main_tutorial', chIdx: 11 },
    shots: [
      { code: 'hero_orbit', label: '🎥 构图环绕 · 90° 旋转立面与俯视对齐房间死角', zone: 'house', pos: [503, 11.5, 9.5], look: [500, 1.0, 0] },
      { code: 'zoom_in', label: '🎥 推镜微距 · 平移观察中心与滚轮/双指缩放细节', zone: 'house', pos: [498, 7.8, 6.8], look: [500, 1.2, -1] },
    ],
    leads: [
      '切到「俯视」，能看清家具和墙之间还差几格。',
      { key:'用「平移」看角落，滚轮缩放，调好点「完成视角」。', touch:'用「平移」看角落，双指缩放，调好点「完成视角」。' },
    ],
    choices: [
      { label:'怕误放家具怎么办？', reply:'调整视角时会暂停摆放，选中的物品也会留着。' },
      { label:'怎么回到原来的角度？', reply:'点「回到全景」。摆放前，再点「完成视角」。' },
    ],
  },
  cafe: {
    mentor: 'man',
    arcLink: { arcId: 'main_tutorial', chIdx: 0 },
    shots: [
      { code: 'wide_establish', label: '🎥 街景建立 · 北街西侧甜心咖啡屋门廊', zone: 'town', pos: [-6.7, 9.5, 1.5], look: [-5, 1.6, -13.5] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 浓缩咖啡机、三格托盘与桌前订单牌', zone: 'town', pos: [-6.7, 6.2, -3.5], look: [-6.0, 1.5, -11.5] },
      { code: 'pan_focus', label: '🎥 动线跟拍 · 皇冠贵客桌位与黄金拉花接力', zone: 'town', pos: [-3.5, 7.5, -1.5], look: [-5.5, 1.5, -12.0] },
      { code: 'hero_orbit', label: '🎥 焦点定格 · AI 搭档上菜收钱与甜美穿搭加成', zone: 'town', pos: [-6.7, 7.0, 0.5], look: [-6.7, 1.5, -10.5] },
    ],
    stageShots: [
      { code: 'zoom_in', label: '🎥 前台特写 · 咖啡机、奶茶机与点心盘', pos: [-4.2, 7.6, 10.4], look: [-0.9, 1.2, -1.4] }, // 机位拉远并偏左：原来贴在暖暖后脑勺上，挡住了吧台
      { code: 'pan_focus', label: '🎥 传菜跟拍 · 三格托盘配餐与桌前订单牌', pos: [3.2, 6.8, 8.8], look: [0.5, 1.2, -0.6] },
      { code: 'zoom_in', label: '🎥 架子特写 · 酱瓶、饼干罐、回收桶与快闪小车', pos: [1.6, 6.6, 9.2], look: [0, 1.4, 0.4] },
      { code: 'hero_orbit', label: '🎥 堂食横移 · 跑堂搭档接力与 3.5 秒黄金拉花窗口', pos: [7.6, 8.2, 10.4], look: [0.4, 1.0, 0.8] },
      { code: 'wide_establish', label: '🎥 全厅俯瞰 · 餐桌小费收取与双倍皇冠贵客', pos: [10.4, 9.6, 11.8], look: [0.1, 0.9, 0.3] },
    ],
    leads: [
      '甜点点盘子就能取。饮料先点机器，外圈变金再点一次取杯。',
      '托盘最多放三样。订单牌变绿了，点一下就能整盘送出。',
      '酱瓶、饼干罐和小车会随关卡摆到后面的架子上。',
      '单人时搭档能送出配好的餐点。双人时请伙伴看好客人。',
      '客人走后记得收桌上的小费，腾出位子接下一位。',
    ],
    choices: [
      { label:'第一单怎么做？', reply:'先看桌前的订单牌。饮料要等，就先开机器，再去拿甜点。' },
      { label:'东西都齐了，怎么还没送？', reply:'核对托盘里的品种和数量。整盘刚好匹配时，订单牌会变绿。' },
    ],
  },
  flower: {
    mentor: 'he',
    arcLink: { arcId: 'main_tutorial', chIdx: 7 },
    shots: [
      { code: 'wide_establish', label: '🎥 街景建立 · 北街中央花语小筑玻璃花房', zone: 'town', pos: [4.5, 9.5, 1.5], look: [5.5, 1.6, -14] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 相邻花朵三消连击与四连五连特殊花束', zone: 'town', pos: [4.0, 6.2, -3.5], look: [4.5, 1.5, -11.6] },
      { code: 'pan_focus', label: '🎥 焦点定格 · 左侧顾客心愿单配花与右侧园艺道具', zone: 'town', pos: [6.5, 7.2, -1.5], look: [5.0, 1.5, -12.0] },
    ],
    stageShots: [
      { code: 'zoom_in', label: '🎥 花台特写 · 交换相邻同色花朵三消采花与条纹/花篮/花冠特效', pos: [-2.4, 6.2, 9.6], look: [-0.8, 0.2, -0.5] },
      { code: 'pan_focus', label: '🎥 心愿跟拍 · 左侧顾客心愿单集花配齐与丝带礼盒交付', pos: [2.2, 6.4, 10.2], look: [0.2, 0.6, -1.2] },
      { code: 'hero_orbit', label: '🎥 搭档协同 · 传送筐选纸捆扎礼盒与园艺金剪共用', pos: [-3.0, 6.8, 10.8], look: [-1.0, 0.3, -0.6] },
      { code: 'wide_establish', label: '🎥 花房全景 · 紧贴杂草晨露消除清场与右侧园艺道具', pos: [-0.6, 7.6, 12.6], look: [-0.6, -0.4, -0.6] },
    ],
    leads: [
      '交换相邻两朵花。横着或竖着连成三朵同色，就能采下来。',
      '四朵连成一排能清一行或一列。五朵直连能收下同色花。',
      '先看心愿单要哪些花。单人时，搭档会帮你包装礼盒。',
      '贴着杂草消除就能清路。采带露珠的花，花露攒得更快。',
    ],
    choices: [
      { label:'先消哪种颜色？', reply:'看看心愿单。先找还缺的花色，再把相邻两朵交换。' },
      { label:'杂草挡路了。', reply:'紧贴杂草消一组就能清掉。需要大范围清场时，试试用金剪。' },
    ],
  },
  tailor: {
    mentor: 'xu',
    arcLink: { arcId: 'main_tutorial', chIdx: 8 },
    shots: [
      { code: 'wide_establish', label: '🎥 街景建立 · 北街东侧星梦裁缝铺流光橱窗', zone: 'town', pos: [14.5, 9.5, 1.5], look: [15.5, 1.6, -13.5] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 四轨绸缎判定线与长针脚流光带', zone: 'town', pos: [14.0, 6.2, -3.5], look: [14.5, 1.5, -11.1] },
      { code: 'pan_focus', label: '🎥 节奏跟拍 · 左两轨 D/F 主控与右两轨搭档合奏', zone: 'town', pos: [16.5, 7.2, -1.5], look: [15.0, 1.5, -12.0] },
    ],
    stageShots: [
      { code: 'pan_focus', label: '🎥 声部特写 · 左两轨 D/F 主针与右两轨 J/K 搭档合奏', pos: [-2.4, 5.8, 9.4], look: [-0.5, 0.8, -0.4] },
      { code: 'zoom_in', label: '🎥 判定线定格 · 四列绸缎纽扣落点与多指触控区', pos: [0, 4.9, 8.4], look: [0, 0.4, 1.6] },
      { code: 'hero_orbit', label: '🎥 流光跟拍 · 长针脚按住到底与暂停原位续接', pos: [2.4, 5.8, 9.4], look: [0.5, 0.8, -0.2] },
      { code: 'wide_establish', label: '🎥 工坊全景 · 14 颗纽扣织就华服与 3D 人台展演', pos: [0, 7.2, 11.5], look: [0, 0.9, 0] },
    ],
    leads: [
      { key:'单人时盯住左边 D、F 两轨。纽扣碰到线时按下。', touch:'单人时盯住左边两轨。纽扣碰到线，就点对应的布料。' },
      { key:'四轨从左到右是 D、F、J、K，也可以用方向键。', touch:'点布料列或下方纽扣，多根手指可以一起按。' },
      '遇到长针脚，按住直到线尾走完，提前松开会断线。',
      '每缝好十四颗纽扣就完成一件衣服。连得越久，得分越高。',
    ],
    choices: [
      { label:'我该看哪两列？', reply:'单人默认看左边两列。要两人一起缝，再切到双人模式。' },
      { label:'长长的线怎么缝？', reply:'纽扣碰线时先按住，等整条尾巴走完再松开。' },
    ],
  },
  fish: {
    mentor: 'shi',
    arcLink: { arcId: 'main_tutorial', chIdx: 9 },
    shots: [
      { code: 'wide_establish', label: '🎥 海岸远景 · 南岸木栈桥与悠然钓场海湾', zone: 'town', pos: [6, 10.5, 36.5], look: [6, 0.8, 23.5] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 黄金船锚抓钩钟摆预判与一键放钩抓取', zone: 'town', pos: [10.5, 5.2, 31.0], look: [6, 0.5, 25.0] },
      { code: 'pan_focus', label: '🎥 深海跟拍 · 珍珠宝箱/深海星钻打捞与蟹笼寻宝', zone: 'town', pos: [2.5, 6.0, 32.0], look: [6, 0.6, 24.6] },
    ],
    stageShots: [
      { code: 'zoom_in', label: '🎥 金爪特写 · 黄金船锚抓钩钟摆瞄准与按重量拉回', pos: [-1.4, 3.8, 10.2], look: [1.2, 0.6, -0.8] },
      { code: 'pan_focus', label: '🎥 深海跟拍 · 顶部鱼讯条、珍珠宝箱与深海星钻抓取', pos: [3.4, 4.2, 10.8], look: [1.8, 0.9, 0.2] },
      { code: 'hero_orbit', label: '🎥 栈桥协同 · 副手声呐聚鱼、涡轮助拉与蟹笼收获', pos: [-0.6, 4.8, 11.4], look: [1.4, 1.0, -0.4] },
      { code: 'wide_establish', label: '🎥 海湾全景 · 底部道具栏大力卷线、爆竹剪线与四叶草寻宝', pos: [1.6, 4.6, 12.5], look: [1.6, 1.0, 0] },
    ],
    leads: [
      { key:'看准金爪方向，按空格下钩。游鱼要往前多瞄一点。', touch:'看准金爪方向，点水面下钩。游鱼要往前多瞄一点。' },
      '浅水小鱼收线快，宝箱分高却很重。最后几秒尽量选近的。',
      '单人时副手能聚鱼、协助拉起重物。你来把握下钩的时机。',
      '钩到大鱼用「大力卷线」，抓错礁石可以用「爆竹剪线」。',
    ],
    choices: [
      { label:'怎么总是差一点？', reply:'鱼还在游，钩子也要走一段。瞄准它前方一点点。' },
      { label:'钩到礁石怎么办？', reply:'能用「爆竹剪线」时，可以剪掉礁石，把时间留给下一钩。' },
    ],
  },
  bakery: {
    mentor: 'man',
    arcLink: { arcId: 'branch_chronicles', chIdx: 4 },
    shots: [
      { code: 'wide_establish', label: '🎥 街区建立 · 东街麦香面包房暖光门庭', zone: 'town', pos: [55, 11.5, 15.5], look: [55, 1.6, 1.5] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 烤炉金色火候指针与双层展示架', zone: 'town', pos: [52, 7.2, 10.5], look: [55, 1.5, 1.5] },
    ],
    stageShots: [
      { code: 'zoom_in', label: '🎥 烤炉特写 · 1、2 号面团入炉与金色火候区间出炉', pos: [-2.2, 5.8, 9.4], look: [-0.8, 1.2, 0.8] },
      { code: 'pan_focus', label: '🎥 展架跟拍 · 4 格展示架陈列与客人气泡按 Q/W/E 交付', pos: [2.4, 6.0, 9.8], look: [1.0, 1.3, 1.2] },
      { code: 'hero_orbit', label: '🎥 副手协同 · 自动糖霜裱花增值与过热烤炉水雾降温', pos: [-1.4, 6.5, 10.6], look: [0.2, 1.2, 1.5] },
      { code: 'pan_focus', label: '🎥 动线检视 · 展架满格管理与焦面包及时清理', pos: [1.6, 6.8, 11.2], look: [0.4, 1.2, 1.6] },
      { code: 'wide_establish', label: '🎥 烘焙全景 · 升级解锁法棍/草莓卷与多炉宽温区', pos: [0, 7.4, 12.2], look: [0, 1.3, 1.9] },
    ],
    leads: [
      '点面团盆，点案板上的面团刷蛋液。再点一下入炉，圆环指针走到金色就点它出炉。',
      '气泡亮了就点它交单。没备齐又快等不及了？点气泡送一份牛角包。',
      '单人时副手会帮忙裱花和降温。记得自己盯火候、交单。',
      '架满先交单。多余的面包拖到架子最左边的试吃盘，下一位客人也会点这款。',
      '升级会添面包种类、增加烤炉，还能让金色区更宽。',
    ],
    choices: [
      { label:'什么时候出炉？', reply:'看指针进金色区再点烤炉。太早拿不出，太晚容易焦。' },
      { label:'架子上没空位了。', reply:'先交单。把多出的拖到试吃盘，得 4 分，还能让客人多等一会儿。' },
    ],
  },
  bistro: {
    mentor: 'man',
    arcLink: { arcId: 'branch_chronicles', chIdx: 1 },
    shots: [
      { code: 'wide_establish', label: '🎥 街区建立 · 西街暖香料理屋灯笼门廊', zone: 'town', pos: [-49, 11.5, 16.5], look: [-49, 1.6, 2.5] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 双厨案板切配、隔空抛锅与水槽净盘', zone: 'town', pos: [-46, 7.2, 11.5], look: [-49, 1.5, 2.5] },
      { code: 'pan_focus', label: '🎥 动线跟拍 · 主题机关厨房与双厨抛投接力', zone: 'town', pos: [-52, 7.8, 12.0], look: [-49, 1.5, 2.5] },
      { code: 'hero_orbit', label: '🎥 焦点定格 · AI 副厨协作与星光小馆胶囊店务', zone: 'town', pos: [-49, 8.2, 13.0], look: [-49, 1.5, 2.5] },
    ],
    stageShots: [
      { code: 'zoom_in', label: '🎥 备菜特写 · 空格拿取生鲜、案板长按 E 切配与下锅烹煮', pos: [-3.0, 12.6, 6.4], look: [-1.2, 0.3, -1.8] },
      { code: 'pan_focus', label: '🎥 出餐跟拍 · 净盘装菜、出餐口空格交单与水槽长按 E 洗碗', pos: [3.0, 12.6, 6.4], look: [1.2, 0.3, -1.8] },
      { code: 'hero_orbit', label: '🎥 机关巡礼 · Shift 冲刺、R/Q 隔空抛投、传送带与浮桥机关', pos: [0, 13.8, 8.0], look: [0, 0.2, -1.6] },
      { code: 'wide_establish', label: '🎥 料理屋全景 · 副厨接力、双人同屏与联机分工', pos: [0, 15.6, 7.4], look: [0, 0, -1.75] },
    ],
    leads: [
      { key:'用 WASD 靠近食材箱，空格拿放，在案板按住 E 切菜。', touch:'用摇杆靠近食材箱，点拿取。放上案板后按住切菜。' },
      '单人时让副厨保持「接力」。你切好菜，副厨能接菜下锅、洗盘和出餐。',
      { key:'单人按 Tab 换人。第 2 关起，选好菜票按 C 送糖恢复耐心。', touch:'单人点「换人」切换厨师。第 2 关起，先点菜票，再点「送糖」恢复耐心。' },
      '星光小馆台面上的东西直接点。锅圈走到金色，就点锅装盘。',
      '开火前先选设备和蓝图卡，用的是本局预算。交对一单就补。',
    ],
    choices: [
      { label:'菜熟了，怎么交单？', reply:'拿净盘靠近锅，盛好再送去出餐口。有水槽时，脏盘拿过去洗净再用。' },
      { label:'怎么和朋友一起做菜？', reply:'进「联机大厅」。同屏选双人，两台设备分别点「我当房主」和「我当副厨」。' },
    ],
  },
  ranch: {
    mentor: 'he',
    arcLink: { arcId: 'branch_chronicles', chIdx: 0 },
    shots: [
      { code: 'wide_establish', label: '🎥 庭院牧场 · 免费领养小鸡奶油与奶油鸡舍落位', zone: 'home', pos: [-494, 11.2, 6.8], look: [-500, 1.0, -3.5], anchor: { kind: 'decor', ids: ['ranch_coop', 'ranch_barn', 'ranch_hutch'], zone: 'home', at: [-500, -3.5] } },
      { code: 'pan_focus', label: '🎥 棚舍巡礼 · 奶油鸡舍、红顶畜棚与胡萝卜兔舍', zone: 'home', pos: [-505, 9.5, 4.5], look: [-500, 1.0, -4.5], anchor: { kind: 'decor', ids: ['ranch_coop', 'ranch_barn', 'ranch_hutch'], zone: 'home', at: [-500, -4.5] } },
      { code: 'zoom_in', label: '🎥 推镜特写 · 每日首次照料必出优选食材与纪念名牌', zone: 'home', pos: [-498, 6.8, 1.5], look: [-501, 0.9, -4.0], anchor: { kind: 'decor', ids: ['ranch_coop', 'ranch_barn', 'ranch_hutch'], zone: 'home', at: [-501, -4.0] } },
      { code: 'hero_orbit', label: '🎥 散步跟拍 · 动物卡片『一起散步』与草地伴行回忆', zone: 'home', pos: [-496, 8.2, 5.2], look: [-500, 1.0, -2.5], anchor: { kind: 'decor', ids: ['ranch_coop', 'ranch_barn', 'ranch_hutch'], zone: 'home', at: [-500, -2.5] } },
    ],
    leads: [
      '打开「牧场」，先领小鸡和鸡舍，再把库存里的鸡舍摆进家。',
      '准备好住处和饲料，它就能慢慢产出。收起住处会暂停生产。',
      '今天第一次好好照料它，下轮用正常饲料就会产出优选材料。',
      '安置好就能「一起散步」。慢慢走，等它跟上再回住处休息。',
    ],
    choices: [
      { label:'小鸡已经领了，怎么安家？', reply:'从牧场点「摆放库存奶油鸡舍」，摆好已有的鸡舍，再放饲料。' },
      { label:'还不亲密，能散步吗？', reply:'安置好就能邀请它「一起散步」。等小家伙跟上，再一起回家歇会儿。' },
    ],
  },
  homeCooking: {
    mentor: 'man',
    arcLink: { arcId: 'branch_chronicles', chIdx: 1 },
    shots: [
      { code: 'zoom_in', label: '🎥 灶台特写 · 24 秒调火搅拌摆盘与 24 道立体家常菜', zone: 'house', pos: [498, 7.6, 6.2], look: [500, 1.2, -1.0], anchor: { kind: 'decor', ids: ['stove', 'kitchen_island'], zone: 'house', at: [500, -1.0] } },
      { code: 'pan_focus', label: '🎥 料理托管 · 取消全额退还食材与满 3 次批量烹饪', zone: 'house', pos: [502, 8.2, 6.8], look: [500, 1.2, -0.5], anchor: { kind: 'decor', ids: ['stove', 'kitchen_island', 'fridge'], zone: 'house', at: [500, -0.5] } },
      { code: 'hero_orbit', label: '🎥 餐桌欢聚 · 摆盘上桌与摇铃邀请居民伙伴入席共餐', zone: 'house', pos: [500, 9.5, 8.5], look: [500, 1.2, 0], anchor: { kind: 'decor', ids: ['dining', 'table'], zone: 'house', at: [500, 0] } },
    ],
    leads: [
      '家里有灶台或岛台就能开火。跟着菜谱调火、搅拌，再装盘。',
      '第一次做成能解锁快捷制作。做满三次，可以一次做几份。',
      '请居民吃饭就把菜摆上桌。想送给好友？登录后在冰箱里选一道菜。',
    ],
    choices: [
      { label:'中途取消会丢材料吗？', reply:'烹饪中取消，食材会退回来。已经做好的菜，要去冰箱里找。' },
      { label:'怎么把菜送给好友？', reply:'在冰箱里选菜和好友，点「送给好友」。云存档核对后扣一份，对方在私聊里领。' },
    ],
  },
  expansion: {
    mentor: 'nonoy',
    arcLink: { arcId: 'main_tutorial', chIdx: 13 },
    shots: [
      { code: 'wide_establish', label: '🎥 室内摇镜 · 右墙房屋升级蓝图（花园洋房/云朵城堡）', zone: 'house', pos: [500, 9.5, 8.5], look: [506, 1.5, 0] },
      { code: 'pan_focus', label: '🎥 庭院俯瞰 · 最高 76×26 格与美化奖励', zone: 'home', pos: [-494, 14.5, 8.5], look: [-500, 1.0, -4] },
    ],
    leads: [
      '到屋里的蓝图前，先看费用和能增加的格子，再决定升不升级。',
      '庭院可以单独扩建。美化度达标后，别忘了去领阶段奖励。',
    ],
    choices: [
      { label:'扩建会弄乱家具吗？', reply:'房屋变大后，原来的家具和地面还留在原位。' },
      { label:'想给菜园腾点地方。', reply:'后院有自己的扩建进度。先去告示牌看看能多出多少地方。' },
    ],
  },
  layouts: {
    mentor: 'shi',
    arcLink: { arcId: 'branch_chronicles', chIdx: 2 },
    shots: [
      { code: 'wide_establish', label: '🎥 全景俯瞰 · 室内与后院各 3 套独立布局方案槽', zone: 'house', pos: [500, 15.5, 13.5], look: [500, 0.4, -1.5] }, // 拉高拉远，整间屋都入镜
      { code: 'zoom_in', label: '🎥 推镜检视 · 缺件费用预览、在田作物保护与一键撤销', zone: 'home', pos: [-498, 10.5, 5.5], look: [-502, 1.0, -5] },
    ],
    leads: [
      '屋里和后院各能保存三套布局。换方案前，先把喜欢的存好。',
      '先看缺件、费用和通路，再决定要不要应用。退出前还能撤销。',
    ],
    choices: [
      { label:'屋里和院子会混在一起吗？', reply:'两边各能存三套。想留住现在的样子，就先存进一个空位。' },
      { label:'套用后还能改吗？', reply:'可以。先看看缺件和费用，应用后不满意就立刻撤销。' },
    ],
  },
  furniture: {
    mentor: 'qi',
    arcLink: { arcId: 'main_tutorial', chIdx: 6 },
    shots: [
      { code: 'zoom_in', label: '🎥 推镜特写 · 走近座椅/沙发按 E 落座休憩', zone: 'house', pos: [500, 7.5, 6.5], look: [500, 1.2, 0], anchor: { kind: 'decor', ids: ['chair', 'sofa'], zone: 'house', at: [500, 0] } },
      { code: 'pan_focus', label: '🎥 环屋摇镜 · 云朵睡衣安眠、书架长篇小说与三排钢琴', zone: 'house', pos: [497, 8.2, 7.5], look: [502, 1.4, -1.5], anchor: { kind: 'decor', ids: ['bed', 'bookshelf', 'piano'], zone: 'house', at: [502, -1.5] } },
    ],
    leads: [
      { key:'退出装修后，走到家具可用的一侧，按 E 互动。', touch:'退出装修后，走到家具可用的一侧，点互动提示。' },
      '椅子能坐，书架能看书，小灯也能单独开关。',
    ],
    choices: [
      { label:'走近了还是没提示。', reply:'先退出装修和拍照，再绕到能使用的那一侧，留出落脚的地方。' },
      { label:'想在屋里听点音乐。', reply:'摆好钢琴，走近就能弹。八音盒也能放曲子。' },
    ],
  },
  photo: {
    mentor: 'laila',
    arcLink: { arcId: 'main_tutorial', chIdx: 11 },
    shots: [
      { code: 'wide_establish', label: '🎥 街景取景 · 自拍环绕、他拍运镜与三脚架延时', zone: 'town', pos: [6, 8.5, 15.5], look: [6, 1.6, 4] },
      { code: 'zoom_in', label: '🎥 焦点特写 · 姿势栏滑动选择与莱拉摄影动作', zone: 'town', pos: [8.5, 5.2, 10.5], look: [6, 1.5, 4] },
      { code: 'hero_orbit', label: '🎥 循环跟拍 · 动作连续循环与最佳快门瞬间', zone: 'town', pos: [3.5, 5.5, 11.0], look: [6, 1.5, 4] },
    ],
    leads: [
      '选自拍或拍别人，拖动画面取景。画面太挤可以先藏起路人。',
      '展开「姿势」，左右滑动挑动作。站好、开心和转圈都可以用。',
      '自拍动作会重复。走动时先停下，站稳就继续摆姿势。',
    ],
    choices: [
      { label:'怎么拍到转身的那一下？', reply:'先选「转圈」，停下来等动作循环，等角度合适再按快门。' },
      { label:'能让路人先离开镜头吗？', reply:'在取景时隐藏路人。想拍自己和伙伴时，记得检查取景画面。' },
    ],
  },
  photoShop: {
    mentor: 'laila',
    arcLink: { arcId: 'main_tutorial', chIdx: 11 },
    shots: [
      { code: 'zoom_in', label: '🎥 摊位特写 · 莱拉摄影器材（相机/自拍杆/三脚架）', zone: 'town', pos: [10, 6.8, 12.5], look: [8, 1.5, 3] },
      { code: 'pan_focus', label: '🎥 姿势预览 · 7 款可学循环拍照动作与永久解锁', zone: 'town', pos: [6, 7.8, 14.5], look: [6, 1.6, 4] },
    ],
    leads: [
      '拍照和学动作都先要有相机。自拍杆调距离，支架能固定镜头。',
      '站好、开心和转圈免费。其他姿势能先预览，再决定要不要学。',
    ],
    choices: [
      { label:'第一件该买什么？', reply:'先有相机就能拍照。自拍杆能调距离，支架能固定机位。' },
      { label:'想先看看动作。', reply:'动作缩略图能预览。看清价格，喜欢再学。' },
    ],
  },
  calendar: {
    mentor: 'qi',
    arcLink: { arcId: 'branch_chronicles', chIdx: 5 },
    shots: [
      { code: 'wide_establish', label: '🎥 四季流转 · 每季 21 天（每月 7 天）小镇日历', zone: 'town', pos: [6, 12.5, 18.5], look: [6, 1.6, 4] },
      { code: 'pan_focus', label: '🎥 昼夜跟拍 · 原速/悠闲/慢生活时钟与回家安眠跨日', zone: 'town', pos: [-18, 9.5, 6.5], look: [-20, 1.6, -8.5] },
      { code: 'zoom_in', label: '🎥 双轨时间 · 现实本地零点刷新日常与真实时间作物生长', zone: 'town', pos: [6, 8.0, 14.0], look: [6, 1.6, 4] },
    ],
    leads: [
      '小镇一个月有七天，三个月换一季。打开镇历能看下次节日。',
      '回屋睡觉可以到次日清晨。只想慢点过，也能在设置里调时间。',
      '作物、签到和每日任务按现实时间走。睡一觉不会让它们刷新。',
    ],
    choices: [
      { label:'睡醒就能收菜吗？', reply:'作物按现实时间长。小镇里睡到天亮，田里的倒计时也不会跳。' },
      { label:'我想慢慢逛。', reply:'在设置里调慢小镇时钟。装修和拍照时，也能让小镇时间暂停。' },
    ],
  },
  festival: {
    mentor: 'qi',
    arcLink: { arcId: 'branch_chronicles', chIdx: 5 },
    shots: [
      { code: 'wide_establish', label: '🎥 庆典全景 · 喷泉广场四季祭典布景与横幅预告', zone: 'town', pos: [6, 10.5, 17.5], look: [6, 1.6, 4] },
      { code: 'zoom_in', label: '🎥 舞台特写 · 春编花环/夏击海鼓/秋配餐篮/冬堆雪人', zone: 'town', pos: [4, 6.8, 12.5], look: [6, 1.5, 4] },
      { code: 'pan_focus', label: '🎥 慢享跟拍 · 无倒计时压力、随时提示撤回与参与纪念', zone: 'town', pos: [9, 7.2, 13.0], look: [6, 1.5, 4] },
      { code: 'wide_close', label: '🎥 暮色收束 · 节日专属居民对白、限定鱼种与换日谢幕', zone: 'town', pos: [6, 9.2, 28.0], look: [6, 1.0, 18] },
    ],
    leads: [
      '看到节日横幅就点开看看。沿路标走到活动点，亲手开始。',
      '春天编花环，夏天击鼓，秋天配餐篮，冬天堆雪人。',
      '活动不扣背包材料。慢慢做完最后一步，就会留下节日纪念。',
      '节日结束，布景会收起。限定鱼也要等节期再来找。',
    ],
    choices: [
      { label:'要准备材料吗？', reply:'不用。活动里的材料都备好了，不会取走你包里的东西。' },
      { label:'做完还能玩吗？', reply:'节日期间可以再玩。纪念保存在活动里，不用重复领。' },
    ],
  },
  companion: {
    mentor: 'nuo',
    shots: [
      { code: 'zoom_in', label: '🎥 推镜特写 · 诺诺伊亲密度 2/5/8 共同回忆解锁', zone: 'town', pos: [8, 6.8, 12.5], look: [6, 1.5, 4] },
      { code: 'hero_orbit', label: '🎥 散步跟拍 · 茶角品茗、共同布置角落与合影日记', zone: 'town', pos: [-16, 7.8, 5.5], look: [-20, 1.6, -8.5] },
    ],
    leads: [
      '和诺诺伊更熟后，可以一起喝茶、布置角落和合影。',
      '完成约定后能翻看日记。每段回忆的初次奖励只领一次。',
    ],
    choices: [
      { label:'约好了，该去哪儿？', reply:'先到诺诺伊身边听她怎么说，再去约好的地方。' },
      { label:'为什么回忆没点亮？', reply:'看看还缺哪一步。布置要正式完成，合影要把她也拍进去。' },
    ],
  },
  community: {
    mentor: 'dada',
    arcLink: { arcId: 'branch_chronicles', chIdx: 4 },
    shots: [
      { code: 'wide_establish', label: '🎥 街区巡礼 · 邻里花园与海风休憩点分期共建', zone: 'town', pos: [42, 11.5, 14.5], look: [46, 1.6, 0] },
      { code: 'zoom_in', label: '🎥 焦点定格 · 街景阶段蜕变与完工互动纪念碑', zone: 'town', pos: [48, 8.2, 11.0], look: [52, 1.6, 1.5] },
    ],
    leads: [
      '面包房建好后，花园和海边任选一处。可以出资，也能到场帮工。',
      '花园水阀带动上下左右，灯绳牵动斜角。亮满九格再手动交工。',
      '一期完成后每天能到现场取种子。全部建好，还有小聚和主题可选。',
    ],
    choices: [
      { label:'手头紧，也能帮忙吗？', reply:'去工地把九格点亮，再点交工。每天第一次帮工能抵掉一部分余款。' },
      { label:'先建花园还是海边？', reply:'两处都开放后，先建哪边都行。第一期建好，就可以回去取种子。' },
    ],
  },
  project: {
    mentor: 'dada',
    arcLink: { arcId: 'branch_chronicles', chIdx: 4 },
    shots: [
      { code: 'wide_establish', label: '🎥 工地俯瞰 · 东街第五家店「麦香面包房」分期工地', zone: 'town', pos: [52, 11.5, 15.5], look: [55, 1.6, 1.5] },
      { code: 'zoom_in', label: '🎥 落成特写 · 麦香面包房开业、关卡/无尽与后续公共工程', zone: 'town', pos: [54, 7.6, 10.5], look: [55, 1.5, 1.5] },
    ],
    leads: [
      '东街面包房分三期建设。先选一笔出资，看看付完还剩多少。',
      '开张后就能进店烘烤。记得面包要交给客人，才算收入。',
    ],
    choices: [
      { label:'必须一次付清吗？', reply:'不用，只投一部分也行。确认前看好这期还缺多少、自己还能剩多少。' },
      { label:'开张以后呢？', reply:'能进店烤面包，也能在公共建设里挑一处新工地。' },
    ],
  },
  daily: {
    mentor: 'dada',
    arcLink: { arcId: 'branch_chronicles', chIdx: 5 },
    shots: [
      { code: 'wide_establish', label: '🎥 广场晨光 · 每日订单自动记录与全勤宝箱', zone: 'town', pos: [6, 9.5, 15.5], look: [6, 1.6, 4] },
      { code: 'zoom_in', label: '🎥 福利定格 · 现实零点刷新与七日连续签到好礼', zone: 'town', pos: [4, 6.8, 11.5], look: [6, 1.5, 4] },
    ],
    leads: [
      '订单和签到按现实日期更新。先看看今天手边能做什么。',
      '完成后回到这里领报酬。别漏掉单独的签到奖励。',
    ],
    choices: [
      { label:'换了镇历，怎么没刷新？', reply:'订单和签到看现实日期。让小镇过一天，订单还是今天的。' },
      { label:'做完了，去哪儿领？', reply:'回到「每日任务」看看已完成的项目，再点对应的领取按钮。' },
    ],
  },
  book: {
    mentor: 'xu',
    arcLink: { arcId: 'main_tutorial', chIdx: 12 },
    shots: [
      { code: 'wide_establish', label: '🎥 街区巡礼 · 服饰/作物/鲜鱼/花卉/家居全图鉴收录', zone: 'town', pos: [14.5, 9.2, 2.5], look: [15.0, 1.6, -12.5] },
      { code: 'zoom_in', label: '🎥 收藏特写 · 整页集齐里程碑大奖与节日限定标注', zone: 'town', pos: [21.5, 7.6, 9.0], look: [22.0, 1.6, 0.0] },
    ],
    leads: [
      '点没点亮的条目看线索。亲手发现后，这一页才会留下记录。',
      '集齐本页必需的条目，再点领取。节日限定不会卡住普通页。',
    ],
    choices: [
      { label:'没见过的鱼，去哪儿找？', reply:'点它的剪影看线索。标着节日限定的，要等节日来再出海。' },
      { label:'一页集齐了呢？', reply:'翻到那一页，点底部的奖励按钮。可选条目不用等齐。' },
    ],
  },
  residents: {
    mentor: 'dada',
    shots: [
      { code: 'wide_establish', label: '🎥 邻里巡礼 · 六位常住居民日常课题（试烤/巡田/点评/海钓/剪报/诗签）', zone: 'town', pos: [6, 10.5, 16.5], look: [6, 1.6, 4] },
      { code: 'pan_focus', label: '🎥 街巷跟拍 · 居民日常、委托与剧场故事独立存档追踪', zone: 'town', pos: [-4, 8.5, 8.5], look: [-5, 1.6, -11.5] },
    ],
    leads: [
      '打开「居民」，看看今天谁想去巡田、试烤，或写一张诗签。',
      '日常和委托分开记。需要当面聊或交东西时，跟着箭头去找人。',
    ],
    choices: [
      { label:'先去找哪位街坊？', reply:'看看今天谁有想做的事。想和谁碰面，就让路标带你去找。' },
      { label:'日常和委托会冲突吗？', reply:'两边各记各的。想回去交委托，打开任务清单就能继续追踪。' },
    ],
  },
  visitors: {
    mentor: 'nonoy',
    shots: [
      { code: 'wide_establish', label: '🎥 访客巡礼 · 达达/诺诺伊/小马尔克斯/乔万尼/莱拉驻点', zone: 'town', pos: [8, 9.5, 15.5], look: [6, 1.6, 4] },
      { code: 'zoom_in', label: '🎥 课题特写 · 来访搭配课题、纸鹤心愿与诺诺伊日常互动', zone: 'town', pos: [24, 8.5, -8.0], look: [28, 2.0, -20.0] },
    ],
    leads: [
      '点头像打开「人物」，看看谁在镇上、今天能去哪儿找。',
      '走近本人再开口。听完约定，完成那件小事，回来接着聊。',
    ],
    choices: [
      { label:'上哪儿找本人？', reply:'打开「人物」，先看今天的去处。有人白天和晚上待的地方不同。' },
      { label:'聊过一次，接下来呢？', reply:'看看档案里的下一步。办好对方拜托的事，再找本人接着聊。' },
    ],
  },
  visits: {
    mentor: 'nuo',
    arcLink: { arcId: 'main_tutorial', chIdx: 11 },
    shots: [
      { code: 'wide_establish', label: '🎥 庭院迎客 · 家园美化度达标解锁居民登门做客', zone: 'home', pos: [-498, 10.5, 5.5], look: [-502, 1.0, -5] },
      { code: 'zoom_in', label: '🎥 礼盒特写 · 居民做客家园评价与登门伴手礼领取', zone: 'home', pos: [-500, 7.2, 1.5], look: [-502, 1.2, -8] },
    ],
    leads: [
      '美化家园，领到能解锁来访的阶段奖励后，回后院看看。',
      '客人会聊聊你的家。离开前看看卡片，别忘了收下伴手礼。',
    ],
    choices: [
      { label:'怎么请街坊来家里？', reply:'先布置家园，看看阶段奖励里哪一档能解锁来访。达标后记得领。' },
      { label:'有伴手礼吗？', reply:'看眼前这张来访卡。还有礼物时，点一下领取就好。' },
    ],
  },
  milestones: {
    mentor: 'dada',
    arcLink: { arcId: 'main_tutorial', chIdx: 14 },
    shots: [
      { code: 'wide_establish', label: '🎥 家园航拍 · 家具与扩建累积美化度阶段大奖', zone: 'town', pos: [-20, 10.5, 6.5], look: [-20, 1.6, -8.5] },
      { code: 'zoom_in', label: '🎥 荣耀定格 · 阶段奖励手动领取与装修历史锁定保护', zone: 'town', pos: [6, 8.5, 15.5], look: [6, 1.6, 4] },
    ],
    leads: [
      '布置和扩建会提高美化度。到达新阶段，再点领取把礼物带回家。',
      '想改位置就先调整。领美化奖励会确认当前布置。',
    ],
    choices: [
      { label:'美化度从哪儿来？', reply:'把家具摆好，或者扩建屋子和院子。新东西放在仓库里还不算。' },
      { label:'领奖后还能撤销吗？', reply:'先调好家具再领奖。领到奖励后，之前的这批摆放就定下来了。' },
    ],
  },
  tasks: {
    mentor: 'dada',
    arcLink: { arcId: 'main', chIdx: 0 },
    shots: [
      { code: 'wide_establish', label: '🎥 街区总览 · 15 阶引导任务、居民委托与日常清单汇总', zone: 'town', pos: [6, 11.5, 16.5], look: [6, 1.6, 4] },
      { code: 'pan_focus', label: '🎥 动线指引 · 脚下金色追踪箭头与跨屋/后院出入口导航', zone: 'town', pos: [-14, 8.8, 6.5], look: [-20, 1.5, -8.5] },
    ],
    leads: [
      '点任务栏就能打开清单。想换路线，去「花灯旅程」挑一条。',
      '点「追踪」，再点金色箭头。路上遇到门，就先带你走过去。',
    ],
    choices: [
      { label:'我想换一条路线。', reply:'打开「花灯旅程」。前十盏灯可以走四条路，换路也会保留进度。' },
      { label:'怎么知道去哪儿交？', reply:'筛选「可交付」，打开要交的那一项。要见本人时，跟着箭头走。' },
    ],
  },
  req: {
    mentor: 'man',
    shots: [
      { code: 'zoom_in', label: '🎥 街角特写 · 居民头顶金色「!」与家门口拜访接取委托', zone: 'town', pos: [-6.7, 7.6, -1.2], look: [-6.0, 1.8, -12.0] },
      { code: 'pan_focus', label: '🎥 交付跟拍 · 绿色完成标记、噗灵报酬与亲密度提升', zone: 'town', pos: [4.5, 7.8, 0.5], look: [5.0, 1.8, -12.5] },
    ],
    leads: [
      '先看看我需要什么、能给多少报酬，再决定接不接。',
      '办妥后回来找我，核对要交的物品，再选一句回应。',
    ],
    choices: [
      { label:'交付时要给出什么？', reply:'看清单上的条件。穿搭只需穿好来见我，作物和布料交出后会用掉。' },
      { label:'我还没攒够，怎么办？', reply:'可以先做别的事。从任务清单里再点追踪，就能继续。' },
    ],
  },
  achievements: {
    mentor: 'dada',
    shots: [
      { code: 'hero_orbit', label: '🎥 荣耀环绕 · 头像菜单「成就」墙与噗灵奖金一键领取', zone: 'town', pos: [6, 8.5, 15.5], look: [6, 1.6, 4] },
    ],
    leads: [
      '打工、种菜和换装都能点亮成就。达成后别忘了去领噗灵。',
    ],
    choices: [
      { label:'我刚达成了一个成就。', reply:'找一找亮起来的那枚奖章。点领取，就能收下奖励。' },
      { label:'还有好几项能领。', reply:'可以一次全部领取。没点亮的奖章，也可以先看看条件。' },
    ],
  },
  fun: {
    mentor: 'qi',
    arcLink: { arcId: 'branch_chronicles', chIdx: 5 },
    shots: [
      { code: 'wide_establish', label: '🎥 广场巡礼 · 许愿喷泉、扭蛋机、八音盒与幸运签筒', zone: 'town', pos: [6, 9.5, 16.5], look: [6, 1.5, 4] },
      { code: 'pan_focus', label: '🎥 海岸摇镜 · 沙滩漂流瓶、观景望远镜与风车高坡', zone: 'town', pos: [18, 10.5, 18.5], look: [16, 1.2, 8] },
    ],
    leads: [
      '路过广场听听八音盒，或去海边捡漂流瓶。扭蛋每次要三十噗灵。',
      '这些小玩具按小镇日期更新。喷泉许愿要五噗灵，回礼看运气。',
    ],
    choices: [
      { label:'有没有不花钱的玩法？', reply:'听听八音盒，或者去海边找漂流瓶。小礼物有当天的次数限制。' },
      { label:'许愿一定有回礼吗？', reply:'每次许愿花五噗灵，回礼看运气。想攒钱，先逛逛也很好。' },
    ],
  },
  dye: {
    mentor: 'xu',
    arcLink: { arcId: 'branch_chronicles', chIdx: 3 },
    shots: [
      { code: 'wide_establish', label: '🎥 街区建立 · 东街奇想染坊彩旗与三色染缸', zone: 'town', pos: [36.6, 10.5, 12.5], look: [36, 1.6, -3.2] },
      { code: 'zoom_in', label: '🎥 推镜特写 · 喷壶/滚筒/泡泡枪与拉链峡谷机关', zone: 'town', pos: [34.5, 7.2, 7.5], look: [36.2, 1.5, -1.5] },
      { code: 'pan_focus', label: '🎥 赛场摇镜 · 乱斗/双队/印花挑战/订单守护四大玩法', zone: 'town', pos: [38.2, 8.4, 9.2], look: [36.0, 1.6, -2.0] },
      { code: 'hero_orbit', label: '🎥 展架特写 · 24 格布料柜收藏、连衣裙/家具印染与赠礼', zone: 'town', pos: [35.0, 6.8, 6.5], look: [36.0, 1.5, -1.0] },
    ],
    stageShots: [
      { code: 'zoom_in', label: '🎥 工具特写 · 1 喷壶快跑、2 滚筒宽刷与 3 泡泡枪跨谷染池', pos: [-4.5, 14.5, 11.5], look: [-1.5, 0.2, 0.5] },
      { code: 'pan_focus', label: '🎥 峡谷机关 · 骑拉链头合拢裂谷、踩大纽扣飞过河与 4 号金印章', pos: [4.5, 15.5, 12.0], look: [1.2, 0.2, 0] },
      { code: 'hero_orbit', label: '🎥 竞技俯瞰 · 染色大乱斗/双队抢染/印花挑战/布料守护', pos: [0, 22.0, 16.5], look: [0, 0, 0.5] },
      { code: 'wide_establish', label: '🎥 画布全景 · 24 格布料收藏柜与连衣裙/家具印花应用', pos: [0.001, 30.0, 20.0], look: [0, 0, 0.6] },
    ],
    leads: [
      '喷壶灵活，滚筒能刷一大片。隔着峡谷，试试射程远的泡泡染枪。',
      '踩大纽扣能飞过峡谷。拉链头开放后，按住它能把裂谷合成路。',
      '自己先练一局，熟悉地图。也能用房间码约朋友来合作。',
      '打完去收藏柜看看。挑块喜欢的布，给衣裙或家具印上花色。',
    ],
    choices: [
      { label:'第一次用哪件工具？', reply:'想边跑边抢点选喷壶。铺大面用滚筒，隔着裂谷试试泡泡染枪。' },
      { label:'没染料了怎么办？', reply:'先松开喷涂，趁这会儿换个位置。等染料回上来，再继续铺色。' },
    ],
  },
};
