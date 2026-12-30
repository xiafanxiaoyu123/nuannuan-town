// 章册沿用无尽收藏里的标记。目标永远按本次手艺判定，不用星级、奖励或历史最佳倒推。
const goal = (name, metric, need, action, unit) => ({ name, metric, need, action, unit, task: `${action} ${need} ${unit}` });
const STAMPS = {
  cafe: {
    'duo:momo': goal('满堂飘香', 'served', 12, '接待', '位客人'),
    'duo:none': goal('云朵奶沫', 'latteCount', 7, '黄金拉花', '次'),
    'solo:momo': goal('午后小聚', 'served', 4, '接待', '位客人'),
    'solo:none': goal('杯心花开', 'latteCount', 3, '黄金拉花', '次'),
  },
  bakery: {
    'duo:momo': goal('面包长街', 'served', 6, '接待', '位客人'),
    'duo:none': goal('金色炉火', 'perfect', 5, '完美出炉', '份'),
    'solo:momo': goal('暖风出炉', 'baked', 4, '成功烤好', '份'),
    'solo:none': goal('焦糖薄脆', 'perfect', 2, '完美出炉', '份'),
  },
  flower: {
    'duo:momo': goal('满城花开', 'handCount', 18, '亲手消花', '次'),
    'duo:none': goal('花礼巡游', 'delivered', 4, '交付花单', '份'),
    'solo:momo': goal('春日手札', 'handCount', 7, '亲手消花', '次'),
    'solo:none': goal('第一束花', 'delivered', 1, '交付花单', '份'),
  },
  tailor: {
    'duo:momo': goal('缎带合奏', 'handCount', 36, '手缝', '针'),
    'duo:none': goal('金针落拍', 'handPerfect', 16, '手缝完美', '针'),
    'solo:momo': goal('彩线小调', 'handCount', 12, '手缝', '针'),
    'solo:none': goal('银针轻响', 'handPerfect', 5, '手缝完美', '针'),
  },
  fish: {
    'duo:momo': goal('逐浪归港', 'caught', 7, '抓获真鱼', '条'),
    'duo:none': goal('潮汐快手', 'quickHooks', 3, '果断神钩', '次'),
    'solo:momo': goal('浅湾来信', 'caught', 3, '抓获真鱼', '条'),
    'solo:none': goal('月光钓线', 'perfects', 2, '顺畅拉回', '次'),
  },
  bistro: {
    'duo:momo': goal('灯火夜市', 'served', 5, '出餐', '份'),
    'duo:none': goal('一气呵成', 'maxCombo', 3, '连续出餐', '份'),
    'solo:momo': goal('双人晚餐', 'served', 2, '出餐', '份'),
    'solo:none': goal('开张小灶', 'served', 1, '出餐', '份'),
  },
};

const stamps = Object.entries(STAMPS).flatMap(([shop, book]) => Object.entries(book).map(([pair, info]) =>
  ({ ...info, shop, pair, key: `plan:${shop}:${pair}` })));

export function stampBook(shop, seen) {
  const pages = stamps.filter(item => item.shop === shop);
  const owns = item => seen?.[item.key] === 1;
  return {
    pages: pages.map(item => ({ ...item, owned: owns(item) })),
    local: `${pages.filter(owns).length}/${pages.length}`,
    total: `${stamps.filter(owns).length}/${stamps.length}`,
  };
}

export function stampVerdict(stamp) {
  const state = stamp.complete ? (stamp.owned ? '再次达成' : '新盖章') : (stamp.owned ? '已收藏' : '待收集');
  return `${stamp.name} · ${state}`;
}

export function shiftStamp(game, seen, plan = game.plan, assist = game.assist) {
  const book = stampBook(game.id, seen);
  const key = `plan:${game.id}:${plan?.id}:${assist?.id}`;
  const stamp = book.pages.find(item => item.key === key);
  if (!stamp) return null;
  const count = game[stamp.metric];
  const current = Number.isSafeInteger(count) && count > 0 ? count : 0;
  const complete = game.endless === true && current >= stamp.need && Number.isFinite(game.score) && game.score > 0;
  const progress = `${stamp.action} ${current}/${stamp.need} ${stamp.unit}`;
  return { ...stamp, current, progress, complete, book };
}
