// 画稿由连续笔画定义。端点放在五列四行的纸格中，同一条边的两个方向视作一笔。
export const TIDES = ['低潮','半潮','满潮'];
export const HEADINGS = ['北','东北','东','东南','南','西南','西','西北'];
export const SAILS = ['半帆','正帆','满帆'];
export const INKS = ['海盐','落霞','星夜'];

const pools = [
  ['crab','招潮蟹',0,'低潮后，谁在岩边挥舞一只大钳子？','那只钳子举了又放。我也朝它招了招手。',[5,6,11,13,8,9]],
  ['star','海星',0,'潮水退到最低，岩石上留下一颗五角星。','海面装不下那么多星星，有一颗留了下来。',[2,8,9,13,18,12,16,11,5,6,2]],
  ['shell','扇贝',1,'水漫到一半，寻找岩缝里那把带褶的小扇子。','我沿着壳上的一道道脊，画完了一整阵风。',[5,1,3,9,17,5,9]],
  ['anemone','海葵',1,'半潮里，那朵像花的动物正伸出小触手。','它开在盐水里，花瓣正忙着捞早餐。',[0,6,1,0,5,6,12,8,3,4,8,9,4]],
  ['shrimp','海虾',2,'涨到满潮，找一找细须比身体还长的那位。','一眨眼，它就倒着游出了我的画框。',[0,1,7,3,9,13,12,16,17,12,7,6,1]],
  ['snail','角螺',2,'满潮时，谁把一个小螺旋背在身上？','圆圆的房子慢慢搬家。等我收好画笔，它才刚刚出发。',[6,7,12,11,6,2,8,13,17,11,10,15,16,11,5,0]]
];
const birds = [
  ['gull','银鸥',0,0,'一身银灰的外衣，翅尖沾了墨。','它在白色的浪尖上，轻轻签了个名。',[10,6,12,8,14]],
  ['tern','燕鸥',1,1,'两条细长的尾羽，像剪开海风的小剪刀。','两片尾羽剪出一道弯，整片天空跟着转身。',[0,6,12,8,4,9,13,12,11,5,0]],
  ['egret','白鹭',-1,2,'细长的腿和雪白的翅膀，落在水边像一朵云。','它把影子叠好，再把长腿轻轻放进海里。',[4,3,7,13,12,6,7,12,17]],
  ['puffin','海鹦',2,1,'白脸颊和一把亮橘色的大嘴。','它衔着小小的日落，从两座岛之间飞过去。',[9,3,2,6,12,13,8,9,13,17,16,10,6]],
  ['cormorant','鸬鹚',-2,0,'乌黑的羽毛，在水面上晾开一双翅膀。','海风把羽毛一根根吹干，它还舍不得收起翅膀。',[0,5,11,12,8,3,4,8,13,12,6,1,0,6,5]],
  ['kingfisher','翠鸟',3,2,'蓝绿的背、橘色的肚皮，贴着海面一闪而过。','那抹蓝一晃就没了。幸好画纸上还留着一笔。',[4,8,3,4,9,8,12,7,8,2,7,6,0,1,6,11,12,16,11,10]]
];

export const COAST_BOOK = [
  ...pools.map(([id,name,level,clue,caption,line])=>({id,name,level,clue,caption,line,site:'tidepool'})),
  ...birds.map(([id,name,turn,trim,clue,caption,line])=>({id,name,turn,trim,clue,caption,line,site:'winddeck'}))
];
export const coastSubject = id => COAST_BOOK.find(item=>item.id === id);
export const coastPages = site => COAST_BOOK.filter(item=>item.site === site);

export function seaBreeze(item,day) {
  const wind = ((Number.isSafeInteger(day) ? day : 0) * 3 + birds.findIndex(([id])=>id===item.id) + 2) % 8;
  const angle = (wind+item.turn+8)%8;
  const shift = item.turn ? (item.turn>0?'顺':'逆')+'时针转 '+Math.abs(item.turn)+' 格' : '与风同向';
  return { wind, angle, trim:item.trim, shift };
}

export function coastMatch(item,day,pose) {
  if (!item || !pose) return false;
  if (item.site==='tidepool') return pose.level===item.level;
  const breeze=seaBreeze(item,day);
  return breeze.angle===pose.angle && breeze.trim===pose.trim;
}

export function coastArchiveError(state) {
  const record=state?.live?.coast;
  if (record===undefined) return '';
  const object=o=>o!==null && typeof o==='object' && !Array.isArray(o);
  if (!object(record) || !object(record.prints) || typeof record.stamp!=='string' ||
      Object.keys(record).length!==2) return '手绘册格式不正确';
  for (const [id,print] of Object.entries(record.prints)) {
    if (!coastSubject(id) || !object(print) || Object.keys(print).length!==3) return '未知海岸画稿';
    if (!Number.isSafeInteger(print.day) || print.day<0 || print.day>(state.gday ?? 0) || typeof print.clean!=='boolean' ||
        !Number.isInteger(print.ink) || print.ink<0 || print.ink>=INKS.length) return '画稿记录有误';
  }
  if (record.stamp && !Object.hasOwn(record.prints,record.stamp)) return '尚未完成这枚邮戳';
  return '';
}
