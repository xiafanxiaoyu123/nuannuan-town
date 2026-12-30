// 地图标签用纸面百分比排版。连线、里程、到达容差和真实目的地全部来自场景入口。
import { HOMES } from './residents.js';
import { CORNER_KITS } from './corner-designs.js';
import { COAST_SITES } from './coast-sites.js';

const whole = [-51,-24,65,32];
const point = (id, title, label, icon, x, y, note) => ({ id, title, label, icon, pin:[x,y], note });
const shops = [
  ['cafe','甜心咖啡屋','咖啡','latte',27,27,'冲泡、出杯、照看座位，别让熟客在门口等太久。'],
  ['flower','花语小筑','花店','sprout',42,18,'辨认花材，按订单配出一束合适的花。'],
  ['tailor','星梦裁缝铺','裁缝','scissors',57,28,'跟着节拍缝制衣服。打磨连击，挑战返场。'],
  ['boutique','搭配小屋','搭配','hanger',68,55,'试搭整套服饰，做新衣、参加搭配赛或翻看自己的作品。'],
  ['dye','奇想染坊','染坊','palette',79,27,'来一场双人合绣，也能独自练习印花和改织。'],
  ['shop_bistro','奇妙料理屋','料理','chef',53,72,'把食材变成热菜，按出餐顺序安排炉火。'],
  ['fish','悠然钓场','钓场','fish',39,83,'去码头钓鱼，或进潮汐水馆布景、投喂和拍照。'],
  ['buildSite','麦香面包房','烘焙','cookie',92,53,'轮换烤箱和货架，试试看能否把握出炉的时机。'],
];
const west = [
  '到小满家看今天的点心，帮她打理门口的橱窗。',
  '青禾把一屋春光留给了植物。到门口看看她的菜园。',
  '拜访阿絮的缝纫角，看看衣料与剪裁的灵感。',
  '去石头的小木屋坐坐，看看码头人的收藏。',
  '小桃的糖果屋藏在第二排。门口是她的那扇小窗。',
  '沿巷子走到乐声传来的地方，看看七弦的音乐角。',
];

export const ATLAS_PAGES = [
  { id:'plaza', name:'镇中心', bounds:whole, stops:[
    point('home','我的小屋','回家','home',21,30,'穿过小屋的绿色后门就是后院。菜地、果园和回收小铺都在那儿。'),
    point('postOffice','花愿邮局','邮局','mail',32,52,'把邮路拼好，选一封回信，再去拜访信里的人。'),
    point('dailyBoard','每日订单板','订单','calendar',43,31,'挑一到三件今天想做的事，完成后记得回来领贴纸。'),
    point('fountain','许愿喷泉','喷泉','drop',51,59,'投一枚硬币试试运气。走到台阶前，再决定要不要投。'),
    point('bandstand','花愿音乐台','音乐','music',63,34,'听音、编曲、登台演出。点亮旅程花灯会唤醒新乐器。'),
    point('seaside_park','彩虹栈桥','乐园','ticket',34,81,'走过栈桥，亲手建一座会营业的海滨乐园。'),
    point('nhomeDoor','诺诺伊的家','拜访','tea',12,70,'拜访海边的小屋。主人外出时，也可以看看她的房间。'),
  ] },
  { id:'shops', name:'店铺', bounds:whole, stops:shops.map(args=>point(...args)) },
  { id:'lane', name:'樱花巷', bounds:[-46,-16,-24,8],
    stops:Object.keys(HOMES).map((id,i) => {
      const name = CORNER_KITS[id].name;
      return { ...point('home_'+id, name+'的家', name, 'door', 22 + i%3 * 28, i<3 ? 38 : 78, west[i]), person:id };
    }) },
  { id:'play', name:'散心', bounds:[-74,-23,74,32], stops:[
    point('tidepool',COAST_SITES.tidepool.name,'潮池','drop',9,48,'调节潮池水位，找出躲在礁石间的小生物，亲手绘制邮戳。'),
    point('fortune','幸运签筒','抽签','sparkles',34,49,'去树下抽一支今日签，读读小镇寄来的祝福。'),
    point('musicbox','海边八音盒','八音盒','music',28,78,'摇动海边的小机关，给散步添一段伴奏。'),
    point('craneRide','大纸鹤','纸鹤','ribbon',42,80,'乘纸鹤俯瞰海岸。旁边的探索手账会给出寻宝线索。'),
    point('starWish','观星许愿石','观星','star',55,80,'到海边的石头旁，留一个心愿给晚风。'),
    point('shroom','弹弹蘑菇','蘑菇','sprout',70,67,'顺着海岸找到蘑菇，跳起来看看远方。'),
    point('capsule','扭蛋机','扭蛋','gift',65,28,'看看今天的奖池。转动前请留意单次价格。'),
    point('winddeck',COAST_SITES.winddeck.name,'风帆','anchor',91,48,'读风标，升起小帆，等海鸟靠近后把它画进手绘册。'),
  ] },
  { id:'east', name:'东海岸', bounds:[13,-12,63,28], stops:[
    point('marques','小马尔克斯','推荐','hanger',20,27,'去搭配小屋东边，听听今天的穿搭推荐。'),
    point('dada','达达','记录','book',56,33,'找达达聊聊，听听他最近整理的见闻。'),
    point('community_garden','邻里花园','花园','sprout',35,54,'一起出力建造花园，留意工地旁边的建材箱。'),
    point('community_shore','海风休憩点','海岸','anchor',59,70,'和街坊一起把海边收拾成适合歇脚的地方。'),
    point('laila','莱拉的相机摊','相机','camera',28,82,'找莱拉看看相机与拍照道具，再到镇上选个好角度。'),
    point('buildSite','麦香面包房','烘焙','cookie',85,26,'出炉后放到货架上，和街坊分享刚烤好的面包。'),
  ] },
];

// 玩家常先想到的是要做什么。检索词只扩充已有地点，不创建传送点。
const activities = {
  home: '种菜 菜地 农田 种田 牧场 喂鸭 后院 做饭 布置 回家 睡觉 养动物 果园',
  postOffice: '寄信 邮路 收信 明信片 回信 邮戳', dailyBoard: '接任务 领订单 日程 集市',
  bandstand: '钢琴 演奏 合奏 弹琴 乐队', seaside_park: '星梦海湾 游乐园 乐园 过山车 摩天轮',
  cafe: '甜品 奶茶 咖啡店 咖啡机 奶茶机 甜品店 甜品铺 拉花 拿铁', flower: '插花 花束 包花',
  tailor: '缝制 缝衣服 缝纫', boutique: '换装 穿搭 搭配赛 衣橱 试衣 服装店',
  dye: '染布 印花 布料柜 改织 合绣', shop_bistro: '餐厅 餐馆 做菜 切菜 洗盘子 厨房',
  fish: '钓鱼 鱼竿 鱼饵 水族馆 水馆 养鱼 码头', buildSite: '工地 面包房工地 烤面包 面包店 烤箱',
  tidepool: '画画 手绘册 画册 西岸', winddeck: '画画 手绘册 画册 东岸',
  fortune: '求签 抽签', musicbox: '点歌', craneRide: '飞行 乘纸鹤 坐纸鹤 航线',
  starWish: '星空 观星', shroom: '跳蘑菇 跳跳', capsule: '抽奖 盲盒 扭蛋',
  community_garden: '社区 共建', community_shore: '社区 共建', laila: '拍照 摄影 买相机',
};

function atlasScore(stop, page, queries) {
  const extra = (activities[stop.id] || '') + ' ' + stop.title.replace('的家', '家');
  let score = 0;
  for (const word of queries) {
    const exact = [stop.title, stop.label, ...extra.split(' ')].includes(word);
    if (exact) score += 8;
    else if (stop.title.includes(word) || stop.label.includes(word)) score += 5;
    else if (extra.includes(word)) score += 3;
    else if (stop.note.includes(word) || page.name.includes(word)) score++;
    else return -1;
  }
  return score;
}

export function findAtlasStops(text, currentPage) {
  const words = String(text || '').normalize('NFKC').trim().replace(/^(我想|我要|想要|怎么|在哪儿|在哪里|哪儿|哪里|可以|带我|能|有|去|找)+/, '')
    .replace(/(在哪里|在哪儿|在哪|怎么去|的位置|呢|呀|啊|吧|吗|[?!。！、，])+$/u, '').split(/[\s，、,]+/u).filter(Boolean);
  const matches = new Map();
  for (const page of ATLAS_PAGES) {
    for (const stop of page.stops) {
      const score = atlasScore(stop, page, words), prev = matches.get(stop.id);
      if (score < 0 || prev?.score > score || (prev?.score === score && page.id !== currentPage)) continue;
      matches.set(stop.id, { stop, page, score });
    }
  }
  return [...matches.values()].sort((a, b) => b.score - a.score);
}

export function atlasPoint(bounds, x, z) {
  const [left,top,right,bottom] = bounds;
  return [(x-left)*100/(right-left), (z-top)*100/(bottom-top)];
}

export function atlasTarget(town, stop) {
  const door = town.inter.find(item => item.id === stop?.id);
  if (!door || !Number.isFinite(door.x) || !Number.isFinite(door.z) || !(door.r > 0)) return null;
  const reach = Math.max(.38, door.r*.82);
  return {
    zone:'town', x:door.x, z:door.z, where:stop.title, manual:true, reach,
    radius:door.r-.04, atId:door.id,
  };
}
