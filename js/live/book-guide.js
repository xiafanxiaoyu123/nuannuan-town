// 图鉴只给出下一步可做的事。价格、材料、时段和拥有状态取自各玩法自身的数据。
import { S, FRIEND_AT, bus } from '../core/state.js';
import { fmt } from '../core/util.js';
import { fishConditions } from '../shared/fish-conditions.js';
import { CATS, CLOTHES, STYLES } from '../shared/clothing.js';
import { CROP } from '../shared/farming.js';
import { DECO, FLOOR } from '../shared/furniture.js';
import { QUALITY_TIERS, ABERRATION_CATALOG, ASTRAL_WINDOW, astralFishingActive } from '../shared/fish-miner.js';
import { townClock } from '../shared/festival-calendar.js';
import { prizeOf } from '../shared/seaside-park.js';
import { CRAFT_MAT, craftStatus } from '../shared/craft-mats.js';
import { festivalAt } from './effects.js';
import { craftPanel } from './craft-panel.js';

function catchGuide(id) {
  const rare = ABERRATION_CATALOG[id];
  const quality = Object.values(QUALITY_TIERS).map(tier => tier.label).join(' → ');
  if (!rare) return { quality };
  const start = townClock(ASTRAL_WINDOW.from).text;
  const end = townClock(ASTRAL_WINDOW.to).text;
  const period = `约 ${start} 至次日 ${end}`;
  const timing = astralFishingActive(S.clock) ? '现在正值星夜时段' : '还没到星夜时段';
  return {
    quality, rare,
    when: `${timing}（镇上时间${period}）。其他时间留意带星光的鱼或鱼王。`,
  };
}

function fishGuide(it) {
  const { short, lead, note, depths } = fishConditions(it, festivalAt()?.id);
  return {
    short, lead, note, depths, fishing: catchGuide(it.id),
    action: 'fish', label: '去钓场',
  };
}

function duration(sec) {
  const minutes = Math.round(sec / 60), hours = Math.floor(minutes / 60);
  return [hours && hours + ' 小时', minutes % 60 && minutes % 60 + ' 分钟'].filter(Boolean).join(' ');
}

function cropGuide(it) {
  const crop = CROP[it.id];
  if (!crop) return { short: '后院', lead: it.hint, note: it.clue, action: 'yard', label: '去农田' };
  const tree = !!crop.tree, time = duration(crop.grow + (tree ? crop.cycle : 0));
  const amount = tree ? `树苗 ${crop.price} 噗灵` : `种子 ${crop.seed} 噗灵`;
  const extra = tree ? `在果树田栽下${crop.tree}，之后约每 ${duration(crop.cycle)} 结果。`
    : `在后院田地播种。背包里有 ${S.seeds?.[it.id] || 0} 颗种子，浇水能缩短等待。`;
  return {
    short: tree ? crop.tree : time,
    lead: `${amount} · ${tree ? '首次自然结果' : '自然成熟'} ${time}`,
    note: `${extra}收获后收录。基础回收价 ${crop.sell} 噗灵。`,
    cropId: crop.id, action: 'yard', label: tree ? '去果园' : '去农田',
  };
}

function outfitGuide(it) {
  const parts = CLOTHES.filter(c => c.set === it.id && ['hair', 'dress', 'shoes'].includes(c.cat));
  const missing = parts.filter(c => !S.owned.includes(c.id));
  const dress = parts.find(c => c.cat === 'dress');
  const focus = missing.find(c => c.cat === 'dress') || missing[0] || dress;
  const style = STYLES[dress?.style]?.name;
  const progress = `${parts.length - missing.length}/${parts.length}`;
  const origin = dress?.only === 'craft' ? '星梦裁缝铺' : dress?.only ? '专属纪念' : null;
  const common = {
    short: `${style || '套装'} · ${progress}`, dress: dress?.id, focus: focus?.id, origin,
    pieces: parts.map(c => ({
      id: c.id, name: c.name, category: CATS.find(cat => cat.id === c.cat).name,
      owned: !missing.includes(c), price: c.only ? null : c.price,
    })),
  };
  if (!missing.length) {
    return { ...common, lead: '发型、衣裙和鞋袜已齐', note: it.effect || it.note, action: 'closet', label: '去衣橱', boutique: !dress?.only };
  }
  if (focus?.only === 'craft') {
    const { set, lack, ok } = craftStatus(S, it.id);
    const mats = lack.map(m => `${CRAFT_MAT[m.id].name} ×${m.need - m.have}`).join('、');
    return {
      ...common, short: '特殊制作', lead: `星梦裁缝铺 · 制作费 ${fmt(set.coins)} 噗灵`,
      note: ok ? '材料和噗灵已备齐，可以前往特殊制作台。' : mats ? `还缺${mats}。在制作台查看各店材料。` : '材料已备齐，还需要攒一些噗灵。',
      action: 'craft', label: '去制作',
    };
  }
  if (focus?.only) return { ...common, short: '专属套装', lead: '专属纪念套装', note: focus.hint || it.clue };
  const cost = missing.reduce((n, c) => n + c.price, 0);
  return {
    ...common, lead: `已收齐 ${progress} · 还需 ${fmt(cost)} 噗灵`,
    note: it.optional ? '小屋按件购买，试穿免费。集齐三件基础款后收录。' : '试穿不花钱，集齐三件后收录。',
    action: 'boutique', label: '去小屋',
  };
}

function residentGuide(it) {
  const count = S.npc?.[it.id]?.t || 0;
  const progress = `${Math.min(count, FRIEND_AT)}/${FRIEND_AT}`;
  return {
    short: it.found ? it.job : '好感 ' + progress, lead: `${it.job} · 好感 ${progress}`,
    note: it.found ? `喜欢${STYLES[it.like]?.name || '混搭'}风格。` : `和居民聊聊，攒到 ${FRIEND_AT} 点好感就会收录。${it.clue || ''}`,
    action: 'npc', label: '看居民',
  };
}

function homeGuide(it) {
  const floor = it.kind === 'floor';
  const def = floor ? FLOOR[it.sourceId] : DECO[it.sourceId];
  const base = { action: 'home', label: '去家园' };
  if (floor) {
    const lead = def.mile !== undefined ? '家园阶段奖励' : def.price ? `铺设每格 ${def.price} 噗灵` : '初始地面';
    return { ...base, short: '地面', lead, note: it.hint };
  }
  const origin = def.indoor === true ? '室内' : def.indoor === 'both' ? '内外通用' : '庭院';
  const size = (def?.size || [1, 1]).join('×');
  if (def.building) return {
    short: '海岛建材', lead: `海风工坊岛 · ${fmt(def.price)} 噗灵`,
    note: `占地 ${size} 格，美化度 +${def.beauty}。从后院西岸上船，前往工坊岛才能搭建。`,
    action: 'island', label: '看海岛',
  };
  const source = {
    harvest: ['成就礼物', '收获 1,000 株作物，领取「丰收之年」成就奖励。'],
    giant: ['巨大作物', '在后院收获对应的巨大作物，收藏会送入装修仓库。'],
    nonoy: ['诺诺伊', `当前亲密度 ${S.live.nonoy?.love || 0}。每天找她聊一次，亲密度提升后会陆续收到礼物。`],
    sponsor: ['纪念收藏', '专属纪念品，获得后会自动收录。'],
  }[def?.only];
  if (source) return {
    short: source[0], lead: source[0], note: source[1],
    ...(def.only === 'harvest' ? { action: 'ach', label: '看成就' } : def.giantCrop ? { cropId: def.cropId, action: 'yard', label: '去农田' } : {}),
  };
  if (def.dyeReward) return { short: '染坊', lead: '染坊收藏', note: def.desc || it.hint, action: 'dye', label: '去染坊' };
  if (def.parkPrize) {
    const cost = prizeOf(def.id).cost;
    return {
      short: `${cost} 张奖券`, lead: `游乐园 · 欢庆奖券 ${S.park?.tickets || 0}/${cost}`,
      note: '完成游乐设施的挑战，攒够奖券后到「奖品」兑换。', action: 'park', label: '去乐园',
    };
  }
  const lead = def?.price ? `${origin} · ${fmt(def.price)} 噗灵` : origin;
  return { short: `${origin} · ${size}`, lead, note: `${it.hint}。占地 ${size} 格，美化度 +${def?.beauty || 0}。`,
    action: 'furniture', label: '去布置' };
}

const GUIDE = {
  fish: fishGuide, crop: cropGuide, set: outfitGuide, npc: residentGuide, decor: homeGuide, floor: homeGuide,
  flower: it => ({ short: it.id.endsWith(':4') ? '同色四连' : '同色五连', lead: it.hint, note: it.clue, action: 'flower', label: '去花店' }),
};

export function bookClue(it) {
  return GUIDE[it.kind]?.(it) || { short: it.source.label, lead: it.hint, note: it.clue };
}

export function openBookSource(ui, it, guide, action = guide.action) {
  if (action === 'craft') return craftPanel(ui, { setId: it.id });
  if (action === 'closet' || action === 'boutique') {
    const wardrobe = ui.game.wardrobe;
    if (wardrobe && guide.focus) wardrobe._focusTarget = { sel: guide.focus, selectOnly: S.owned.includes(guide.focus) };
    bus.emit(action === 'closet' ? 'openCloset' : 'openBoutique');
    return;
  }
  if (action === 'npc') return ui.residentPanel(it.id);
  if (action === 'ach') return ui.achPanel();
  if (action === 'yard') {
    const world = ui.game.homesteadWorld;
    if (world?.visitFarm) return world.visitFarm({ cropId: guide.cropId });
    return bus.emit('openYard');
  }
  if (action === 'furniture') {
    const world = ui.game.homesteadWorld;
    if (world?.buildFurniture) return world.buildFurniture(it.sourceId);
    return bus.emit('openHome');
  }
  if (action === 'home') return bus.emit('openHome');
  if (action === 'island') return bus.emit('buildIslandPanel');
  if (action === 'park') return ui.game.openPark();
  if (action === 'dye') return bus.emit('openDye');
  // 查来源只打开店铺大厅，第一次营业仍由玩家决定何时开始。
  bus.emit('openShop', action, { fromPlayer: false });
}
