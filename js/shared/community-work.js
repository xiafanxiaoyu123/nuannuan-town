import { CROP } from './farming.js';
import { RECIPE, parseDishKey, dishPrice } from './homestead.js';
import { COMMUNITY_THEMES } from './community-projects.js';

const QUALITY = { normal: '家常', tasty: '可口', fine: '精致' };

// 折抵沿用原工地的作物基础价与一份料理 180。限时行情只用于显示机会成本。
export function workMaterials(kind, crops, dishes) {
  if (kind === 'crops') return crops.map(({ id, have, held, unit, use }) => ({
    key: id, have, held, unit, use, name: CROP[id].name, value: CROP[id].sell,
    free: Math.max(0, have - held),
  }));
  if (kind !== 'dishes') return [];
  return Object.entries(dishes || {}).flatMap(([key, have]) => {
    const dish = parseDishKey(key);
    if (!dish || !Object.hasOwn(RECIPE, dish.recipe) || !Number.isSafeInteger(have) || have <= 0) return [];
    const flavor = QUALITY[dish.quality] + (dish.variant === 'milky' ? '奶香' : '');
    return [{ key, have, free: have, held: 0, name: RECIPE[dish.recipe].name + ' · ' + flavor,
      unit: dishPrice(key), value: 180, dish }];
  });
}

const SEATS = new Set(['chair', 'bench', 'n_bean', 'sofa', 'ottoman', 'pk_swing', 'pk_shell']);
const LIGHTS = new Set(['n_lamp', 'floorlamp', 'lamp', 'lantern', 'pk_lamp', 'pk_ferris']);
const FLOWERS = new Set(['plant', 'flowerbed', 'flower', 'ranch_flower', 'n_flower', 'flowerbox', 'pk_cotton']);
const PATHS = new Set(['rug', 'path', 'stone', 'mat', 'paving']);

// 评分只说明已布置的家具和公共工程，不暗示金币、收益或掉落加成。
export function reviewWork(placed, decor, phases, theme) {
  const list = placed.filter(p => decor[p?.id]);
  const group = ids => list.filter(p => ids.has(p.id));
  const seats = group(SEATS), lights = group(LIGHTS), flowers = group(FLOWERS), paths = group(PATHS);
  const names = rows => [...new Set(rows.map(p => decor[p.id].name))];
  const proposal = phases === 6 && COMMUNITY_THEMES.find(row => row.id === theme);
  const passage = {
    score: Math.min(30, phases * 6 + Math.min(12, paths.length * 3)), max: 30,
    items: [...(phases ? ['公共工程 ' + phases + '/6 期'] : []), ...names(paths)],
    rule: '每期工程 6 分，地毯和步道每件 3 分，家具最多计 12 分。',
  };
  const comfort = {
    score: Math.min(30, seats.length * 4 + lights.length * 3 + Math.min(8, flowers.length * 2)), max: 30,
    items: [...names(seats), ...names(lights), ...names(flowers)],
    rule: '座椅每件 4 分，灯具每件 3 分，花草每件 2 分，花草最多计 8 分。',
  };
  const decoration = {
    score: proposal ? 20 + Math.min(10, flowers.length * 2) : Math.min(8, flowers.length * 2), max: 30,
    items: [...(proposal ? [proposal.name] : []), ...names(flowers)],
    rule: '花草每件 2 分，最多 8 分。两处完工后选定提案得 20 分，花草上限提高到 10 分。',
  };
  const total = passage.score + comfort.score + decoration.score;
  const grade = total >= 70 ? '让人想多待一会儿的小镇' : total >= 45 ? '渐渐有了生活的样子' : total >= 25 ? '还在慢慢添置' : '刚刚开始';
  const buffLine = proposal ? proposal.line : phases === 6 ? '去公共空间挑一个居民提案，就能换上新布景。'
    : '两处一共建好了 ' + phases + '/6 期。全部落成后可免费更换主题。';
  return { passage, comfort, theme: decoration, total, max: passage.max + comfort.max + decoration.max, grade,
    themeId: proposal?.id || '', buffActive: !!proposal, buffLine };
}
