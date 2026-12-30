// 公共建设与面包房共用单期结算。余额与库存由客户端在提交时复核。
export const COMMUNITY_PROJECTS = [
  {
    id: 'garden', name: '邻里花园', color: '#75b88d', require: '先完成麦香面包房的全部建设',
    icon: 'sprout', location: '小镇东侧', activity: '花圃共灌', effect: '九朵花', unit: '朵', helper: '青禾',
    phases: [
      { name: '清理与围边', cost: 1200, note: '围出花圃，留好前方小路', resident: '青禾', npc: 'he', line: '我量过木料啦。把路留宽一点，送花的推车就能拐进来。' },
      { name: '种下花木', cost: 2200, note: '栽下樱花树与四季花圃', resident: '小桃', npc: 'nuo', line: '前排种粉色的花好吗？小孩子蹲下来，也能闻见香味。' },
      { name: '花园落成', cost: 3600, note: '放好长椅，立起纪念牌', resident: '青禾', npc: 'he', line: '长椅就朝着小路。最好坐下时，枝头刚好能给人遮阳。' },
    ],
    memory: '木桩、第一棵树、向着小路的长椅。花园里每一样东西，都给来往的人留了位置。',
    visits: [
      '青禾把沾着露水的枝条放在长椅旁。小桃数到第九朵花，轻轻说了句“早安”。',
      '小桃拿两片落花夹在书里。青禾在边上一笔一画，记下了今天浇水的人。',
      '一只小灰雀停在花架边。谁也没说话，直到它叼着一截细草往树梢飞去。',
    ],
  },
  {
    id: 'shore', name: '海风休憩点', color: '#77a7c3', require: '先完成麦香面包房的全部建设',
    icon: 'anchor', location: '东南海岸', activity: '海风灯阵', effect: '九盏灯', unit: '盏', helper: '石头',
    phases: [
      { name: '铺好木台', cost: 1800, note: '铺出临海观景木台', resident: '石头', npc: 'shi', line: '我扛来两趟木头，你再看看纹路。铺顺了，赤脚走也不会扎。' },
      { name: '搭起遮阴架', cost: 3200, note: '架起浅蓝色遮阳棚', resident: '小满', npc: 'man', line: '屋檐底下留一小块空地吧。我想带一壶热茶，分给等船的人。' },
      { name: '海风落成纪念', cost: 5000, note: '安上长椅、风向标和纪念牌', resident: '石头', npc: 'shi', line: '风向标装好那天，我们就在这儿坐一会儿，看看海风从哪来。' },
    ],
    memory: '木台晒暖了，棚下有一条长椅。傍晚亮起一串小灯，站在码头也能找到回来的方向。',
    visits: [
      '石头把小灯朝海面转了转，水里多出九颗星。小满把热茶递过来，让你先挑一颗。',
      '一阵海风把风向标拨得咔哒响。石头用指节敲着木板，接上风吹来的节拍。',
      '小满讲起面包房第一炉烤得最圆的餐包。大家把灯调暗一点，刚好看清水面上的月亮。',
    ],
  },
];

export const COMMUNITY_THEMES = [
  { id: 'night-lights', name: '夜灯花园', line: '青禾沿小路挂起暖色灯，夜里也看得清归途。', icon: 'bulb' },
  { id: 'story-board', name: '海风故事牌', line: '小满把第一天的心情写在牌上，给路过的人看。', icon: 'book' },
  { id: 'four-season', name: '四季花圃', line: '小桃挑了四季花种，小镇换季时，花箱也会换色。', icon: 'sprout' },
];

const integer = n => Number.isSafeInteger(n) && n >= 0;

// 有些旧档恰好停在本期满额。只推进这一期，超出部分不记入下一期。
export function projectStage(project, record = {}) {
  const end = project.phases.length;
  let phase = integer(record?.phase) ? Math.min(record.phase, end) : 0;
  let paid = phase < end && integer(record?.paid) ? record.paid : 0;
  if (phase < end && paid >= project.phases[phase].cost) { phase++; paid = 0; }
  const done = phase === end;
  const remaining = done ? 0 : project.phases[phase].cost - paid;
  const spent = project.phases.slice(0, phase).reduce((sum, p) => sum + p.cost, paid);
  const total = project.phases.reduce((sum, p) => sum + p.cost, 0);
  return { phase, paid, done, remaining, spent, total };
}

export function projectPayment(project, amount) {
  if (!integer(amount) || !amount || !integer(project?.remaining) || !project.remaining) return null;
  const value = Math.min(amount, project.remaining);
  const phase = project.phase + Number(value === project.remaining);
  const paid = phase === project.phase ? project.paid + value : 0;
  return { value, phase, paid };
}

export function publicWork(id, day) {
  const p = COMMUNITY_PROJECTS.find(project => project.id === id);
  if (!p) return '';
  return p.visits[day % p.visits.length];
}
