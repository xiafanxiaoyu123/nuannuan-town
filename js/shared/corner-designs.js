// 樱花巷的两层陈列架。每位街坊有一张四件草图和一张六件草图，沿用布置后物件的行列顺序。
// 解的唯一性由验收逐张穷举。设计稿只供收好后复原、给出一步提示，摆放时按线索逐条判断。
function sketch(title, label, reply, closing, layout, clues) {
  return { title, label, reply, closing, layout, clues, width: layout.length / 2 };
}

export const CORNER_KITS = Object.freeze({
  man: {
    name: '小满', ink: '#c15b38', tint: '#ffd99a',
    pieces: [['loaf', '面包'], ['tart', '草莓挞'], ['milk', '牛奶'], ['jam', '果酱'], ['lamp', '提灯'], ['cup', '热可可']],
    warm: sketch('奶油早点铺', '开个早餐摊', '好呀，第一杯热可可留给早起扫街的人。', '摆好早餐，闻着香气出门的人就不会空着肚子啦。', '1032', [
      ['leftNext', 1, 0], ['above', 1, 3],
    ]),
    own: sketch('晚归点心屋', '留一盏夜灯', '那我把小灯拧亮。再晚回来，也能吃上热面包。', '最后一个牛角包给晚班回来的店员，她还带了一朵花。', '254031', [
      ['diagonal', 5, 1], ['left', 0, 3], ['beside', 5, 2], ['column', 0, 2], ['above', 4, 1],
    ]),
  },
  he: {
    name: '青禾', ink: '#337b62', tint: '#bbebae',
    pieces: [['sprout', '嫩芽'], ['sun', '向日葵'], ['tulip', '郁金香'], ['can', '水壶'], ['honey', '蜜罐'], ['hyacinth', '风信子']],
    warm: sketch('邻里育苗架', '一起育苗', '我最喜欢清早。等种子发芽，你来数第一片小叶子。', '小苗长高了。最小的那一盆，风一吹就朝你点头。', '3210', [
      ['leftNext', 1, 0], ['above', 2, 0],
    ]),
    own: sketch('换花小站', '办个换花会', '带走喜欢的花，留下一粒种子。就这么约定吧。', '路过的人留了一束新的花。我还不知道它叫什么。', '301524', [
      ['left', 3, 1], ['above', 0, 2], ['diagonal', 4, 0], ['column', 3, 5], ['diagonal', 5, 0],
    ]),
  },
  xu: {
    name: '阿絮', ink: '#8453a4', tint: '#e5caff',
    pieces: [['spool', '线轴'], ['yarn', '毛线球'], ['bow', '蝴蝶结'], ['hat', '软帽'], ['dress', '连衣裙'], ['tin', '扣子盒']],
    warm: sketch('巷口缝补铺', '给街坊补衣', '门口摆一盒针线，就能多救回几件舍不得丢的旧衣服。', '第一位客人要补一个口袋。他把这件外套穿了整整十年。', '2301', [
      ['leftNext', 2, 3], ['above', 3, 1],
    ]),
    own: sketch('试帽小橱窗', '搭一扇橱窗', '你选颜色，我做帽子。这一季，我们俩都是设计师。', '今天有三个人照着橱窗学会了系蝴蝶结。', '325401', [
      ['column', 4, 3], ['above', 5, 1], ['leftNext', 3, 2], ['top', 2], ['middle', 0],
    ]),
  },
  shi: {
    name: '石头', ink: '#346c9b', tint: '#b0e5ef',
    pieces: [['fish', '小银鱼'], ['shell', '贝壳'], ['float', '浮漂'], ['bottle', '漂流瓶'], ['boat', '小船'], ['beacon', '灯塔']],
    warm: sketch('小小潮汐站', '记录水位', '潮水不会说话，可它在浮漂上画了好多条线。', '今天海水退得早，石缝里的小螃蟹都露头了。', '1302', [
      ['leftNext', 0, 2], ['above', 1, 0],
    ]),
    own: sketch('海边拾物架', '收集漂流瓶', '海湾也会写信。我们腾个架子，替它收好。', '瓶子里那张纸只画了两条鱼。一大一小，像在回家。', '103254', [
      ['beside', 4, 5], ['diagonal', 2, 0], ['above', 3, 4], ['left', 1, 3], ['row', 2, 5],
    ]),
  },
  nuo: {
    name: '小桃', ink: '#b34372', tint: '#ffd1e0',
    pieces: [['frame', '相框'], ['book', '剪报'], ['mail', '信封'], ['pen', '铅笔'], ['camera', '相机'], ['star', '星星']],
    warm: sketch('剪报小展', '贴上好消息', '我想把大家做好事的样子都记下来，你帮我挑头条吧。', '今天头条是邻居们给流浪猫搭的小屋。还缺一张猫的照片！', '3012', [
      ['leftNext', 3, 0], ['above', 3, 1],
    ]),
    own: sketch('星星照相馆', '办一场影展', '留个位置给镜头后面的人。这次换我来拍你。', '我最喜欢的那张，大家都在看镜头，只有大喵在看烤肉。', '154203', [
      ['middle', 0], ['above', 5, 0], ['row', 2, 3], ['leftNext', 1, 5], ['column', 4, 3],
    ]),
  },
  qi: {
    name: '七弦', ink: '#896329', tint: '#f7df9d',
    pieces: [['bell', '风铃'], ['score', '乐谱'], ['quill', '羽毛'], ['moon', '月牙'], ['candle', '蜡烛'], ['harp', '竖琴']],
    warm: sketch('风声采集处', '为风写诗', '你听。屋檐下的风铃，刚好替我们写完了第一行。', '巷口的风吹短了句子，留下一段轻轻的尾音。', '2031', [
      ['leftNext', 3, 1], ['above', 0, 1],
    ]),
    own: sketch('月下小乐台', '邀街坊听歌', '我来拨弦，你来点灯。小镇的夜晚就有了前奏。', '唱到末尾，隔壁传来一个小小的声音。有人在和我合唱。', '231450', [
      ['above', 2, 4], ['diagonal', 5, 1], ['beside', 0, 5], ['rightEnd', 1], ['left', 2, 3],
    ]),
  },
});

const RELATIONS = {
  above:    { match: (x, y, w) => x + w === y, line: (a, b) => a + '在' + b + '正上方' },
  leftNext: { match: (x, y, w, row) => row && x + 1 === y, line: (a, b) => a + '紧挨在' + b + '左边' },
  diagonal: { match: (x, y, w, row) => !row && Math.abs(x % w - y % w) === 1, line: (a, b) => a + '与' + b + '斜对角相邻' },
  column:   { match: (x, y, w) => x % w === y % w, line: (a, b) => a + '与' + b + '在同一列' },
  row:      { match: (x, y, w, row) => row, line: (a, b) => a + '与' + b + '摆在同一层' },
  left:     { match: (x, y, w, row) => row && x < y, line: (a, b) => a + '在' + b + '左边，同一层' },
  beside:   { match: (x, y, w, row) => row && Math.abs(x - y) === 1, line: (a, b) => a + '与' + b + '左右相邻' },
  rightEnd: { match: (x, y, w) => x % w === w - 1, line: a => a + '在最右边' },
  top:      { match: (x, y, w) => x < w, line: a => a + '在上层' },
  middle:   { match: (x, y, w) => x % w === 1, line: a => a + '在中间那一列' },
};

export function cornerClues(kit, plan, layout) {
  return plan.clues.map(([kind, a, b]) => {
    const rule = RELATIONS[kind], x = layout.indexOf(a), y = layout.indexOf(b), w = plan.width;
    const match = rule.match(x, y, w, (x < w) === (y < w));
    return { match, line: rule.line(kit.pieces[a][1], kit.pieces[b]?.[1]), pieces: b == null ? [a] : [a, b] };
  });
}

export function cornerHint(layout, target) {
  const pos = [...layout].findIndex((id, i) => id !== target[i]);
  return pos < 0 ? null : [pos, layout.indexOf(target[pos])];
}

export function swapPlaces(layout, a, b) {
  if (a === b || ![a, b].every(i => Number.isInteger(i) && i >= 0 && i < layout.length)) return layout;
  const pieces = [...layout];
  [pieces[a], pieces[b]] = [pieces[b], pieces[a]];
  return pieces.join('');
}
