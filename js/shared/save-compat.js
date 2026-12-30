// 已发布数据的窄迁移。只处理有明确含义的历史字段；不读存储、不发奖励。
// 客户端导入、启动与服务端预检共用，重复执行不会重复合并物品或订单进度。
import { DECO } from './furniture.js';
import { CRAFT_MAT, CRAFT_EGGS, CRAFT_SHOPS } from './craft-mats.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const recorded = (value, key) => record(value) && Object.hasOwn(value, key) ? value[key] : 0;
const validDecorId = id => typeof id === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(id);
const validUnknownDecorId = id => validDecorId(id) && !DECO[id];
const validCraftId = id => typeof id === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(id);
const CRAFT_EGG_IDS = new Set(CRAFT_EGGS.map((egg) => egg.id));
const POST_308_CRAFT_MAT_IDS = new Set(Object.keys(CRAFT_MAT));
const POST_308_CRAFT_EGG_IDS = new Set(CRAFT_EGGS.map((egg) => egg.id));
const POST_308_CRAFT_SHOPS = new Set(CRAFT_SHOPS);
// 3.0.8 线上家具目录是兼容基线；从当前目录动态取差集，避免以后新增家具漏登记。
// 线上基线固定为 109 件，当前目录之外的合法未知 ID 仍由 migrateUnknownDecor 归档。
const LEGACY_308_DECOR_IDS = new Set([
  'arch', 'bath_laundrybasket', 'bath_shower', 'bath_toilet', 'bath_towelrack', 'bath_tub', 'bath_vanity', 'bath_washer',
  'bed', 'beehive', 'bench', 'bigplot', 'birdhouse', 'bookshelf', 'carousel', 'catbed', 'catstatue', 'chair', 'coffee', 'desk',
  'dining', 'fence', 'fireplace', 'floorlamp', 'flower_vase', 'fountain', 'garden_table', 'giant_moonflower', 'giant_pumpkin',
  'giant_rose', 'giant_sunflower', 'goldfountain', 'hammock', 'kitchen_counter', 'kitchen_fridge', 'kitchen_hutch',
  'kitchen_island', 'kitchen_microwave', 'kitchen_pantry', 'kitchen_sink', 'kitchen_stove', 'lamp', 'mailbox', 'momohut',
  'mushroom', 'musicbox', 'n_bean', 'n_bench', 'n_crane', 'n_lamp', 'n_mobile', 'n_momo', 'n_screen', 'n_shelf', 'ottoman',
  'photo_frame', 'piano', 'picnic', 'pinwheel', 'plant', 'plot', 'pond', 'pot', 'ranch_barn', 'ranch_cookstation', 'ranch_coop',
  'ranch_fence', 'ranch_flower', 'ranch_gate', 'ranch_hay', 'ranch_hutch', 'ranch_lantern', 'ranch_picnic', 'ranch_sign',
  'ranch_trough', 'rug', 'rug_cat', 'rug_cloud', 'rug_petal', 'rug_sakura', 'sakura', 'scarecrow', 'sideboard', 'sofa',
  'sprinkler', 'step_moss', 'swing', 'teacart', 'teaset', 'tree', 'tulips', 'tv', 'vane', 'vanity', 'wardrobe', 'windowseat',
  'yard_column', 'yard_door', 'yard_foundation', 'yard_railing', 'yard_roof', 'yard_roof_corner_inner', 'yard_roof_corner_outer',
  'yard_roof_flat', 'yard_roof_slope', 'yard_slab', 'yard_stairs', 'yard_wall', 'yard_window',
]);
const POST_308_DECOR_IDS = new Set(Object.keys(DECO).filter(id => !LEGACY_308_DECOR_IDS.has(id)));
const validPlacementForArchive = (p, legacy = false, shouldArchive = validUnknownDecorId, list = null, zone = 'yard', allowLegacyBuilding = false) => {
  if (!record(p) || !shouldArchive(p.id)) return false;
  if (!Number.isSafeInteger(p.gx) || p.gx < (legacy ? -1000 : 0) || p.gx > 1000) return false;
  if (!Number.isSafeInteger(p.gz) || p.gz < (legacy ? -1000 : 0) || p.gz > 1000) return false;
  if (!Number.isSafeInteger(p.rot ?? 0) || (p.rot ?? 0) < 0 || (p.rot ?? 0) > 3) return false;
  const level = p.level ?? 0;
  if (!Number.isSafeInteger(level) || level < 0) return false;
  if (level === 0) return true;
  if (zone === 'build') return level <= 4 && Array.isArray(list) && list.some(s => record(s) && s.id === 'yard_slab' && (s.level ?? 0) === level);
  if (zone === 'yard' && (legacy || allowLegacyBuilding)) return level <= 2 && Array.isArray(list) && list.some(s => record(s) && s.id === 'yard_slab' && (s.level ?? 0) === level - 1);
  return false;
};

// 旧版导出没有独立的试玩格式。按当时一起发放的解锁和库存识别，不随新店和新品扩展。
const legacyTrialShops = ['cafe', 'flower', 'tailor', 'fish', 'bakery'];
const legacyTrialStock = [
  'radish', 'strawberry', 'tulip', 'pumpkin', 'sunflower', 'rose', 'wheat', 'blueberry', 'cotton', 'moonflower',
  'apple', 'peach', 'orange', 'cherry', 'lemon',
];

export function hasLegacyTrialGrants(data) {
  const photo = data.live?.photo;
  if (!photo?.camera || !photo.stick || !photo.tripod) return false;
  if (!data.buildQuest?.rewarded || !(data.house >= 3 && data.yardLv >= 5)) return false;
  const shops = legacyTrialShops.map(id => data.shops?.[id]);
  if (!shops.every(shop => shop?.lv === 5 && shop.stage >= 11)) return false;

  // 普通档也能打开旧秘密面板。只看标记、余额或单项满级都会误判。
  const untouched = legacyTrialStock.filter(id => data.crops?.[id] === 9999);
  if (untouched.length > legacyTrialStock.length / 2) return true;
  // 卖掉整批库存时仍可由开局补给和从未营业的满级店铺交叉识别。
  return data.coins >= 1_000_000_000 && shops.some(shop => shop.plays === 0);
}

export const PHOTO_THEMES = Object.freeze([
  Object.freeze({ id: 'sunset', name: '晴空风车原野', sky: '#bfe6ff', hill: '#98de9b', sun: '#ffe066' }),
  Object.freeze({ id: 'sakura', name: '春日樱吹雪', sky: '#ffd6e5', hill: '#8fd9a8', sun: '#fff3b0' }),
  Object.freeze({ id: 'starry', name: '星夜月见湾', sky: '#3b4371', hill: '#5c7a99', sun: '#f6d365' }),
  Object.freeze({ id: 'meadow', name: '暖阳向日葵丘', sky: '#ffe5b4', hill: '#e8a87c', sun: '#ff7f50' }),
]);

// 历史数字按原模型的 %4 映射显示，存档仍保留原数字，不改写家具/布局内容。
export function photoThemeIndex(value) {
  if (value === undefined) return 0;
  if (count(value) && value <= 20) return value % PHOTO_THEMES.length;
  return PHOTO_THEMES.findIndex(theme => theme.id === value);
}
export const photoThemeId = value => PHOTO_THEMES[photoThemeIndex(value)]?.id;

export const fertilizerCount = state => count(state.stats?.fertilizer) ? state.stats.fertilizer : 0;
export function addFertilizer(state, amount = 1) {
  if (!count(amount) || !Number.isSafeInteger(fertilizerCount(state) + amount)) throw new Error('花肥数量无效');
  state.stats = state.stats || {};
  state.stats.fertilizer = fertilizerCount(state) + amount;
  return state.stats.fertilizer;
}
export function useFertilizer(state) {
  if (!fertilizerCount(state)) return false;
  state.stats.fertilizer--;
  return true;
}

const MARKET_STATS = Object.freeze({ games: 'plays', harvest: 'harvested' });
export function migrateMarketOrders(data) {
  if (!record(data.live?.market) || !Array.isArray(data.live.market.orders)) return data;
  let changed = false;
  const orders = data.live.market.orders.map(order => {
    if (!record(order) || !MARKET_STATS[order.stat]) return order;
    const stat = MARKET_STATS[order.stat], actual = recorded(data.stats, stat);
    const legacy = recorded(data.stats, order.stat), base = recorded(order, 'base');
    // 畸形字段交给严格校验报错，不能以迁移为名擦掉坏数据。
    if (![actual, legacy, base, recorded(order, 'carriedProgress'), recorded(order, 'prog'), recorded(order, 'cur')].every(count)) return order;
    // 旧订单没有记录正确统计的创建时总量，无法反推本周起点。
    // 只保留可证实的旧计数/已记录进度，再锚定当前总量，避免把历史总数当成本周奖励。
    const progress = Math.max(0, legacy - base, recorded(order, 'prog'), recorded(order, 'cur'), recorded(order, 'carriedProgress'));
    changed = true;
    return { ...order, stat, base: actual, carriedProgress: progress };
  });
  return changed ? { ...data, live: { ...data.live, market: { ...data.live.market, orders } } } : data;
}

export function migrateUnknownDecor(data, shouldArchive = validUnknownDecorId) {
  if (!record(data)) return data;
  const legacy = (data.v || 1) < 2;
  const allowLegacyBuilding = data.buildMigrationVersion === undefined;
  const zoneForKey = key => key === 'buildPlaced' ? 'build' : key === 'placed' ? 'yard' : 'house';
  const shouldRestore = id => Boolean(DECO[id]) && !shouldArchive(id);
  const hasUnknownBag = record(data.decor) && Object.entries(data.decor).some(([id, n]) => shouldArchive(id) && count(n));
  const hasRestorableArchive = record(data.unknownDecorArchive) && Object.entries(data.unknownDecorArchive).some(([id, n]) => shouldRestore(id) && count(n));
  const hasUnknownPlaced = ['placed', 'placedIn', 'buildPlaced'].some(key => Array.isArray(data[key]) && data[key].some(p => validPlacementForArchive(p, key === 'placed' && legacy, shouldArchive, data[key], zoneForKey(key), allowLegacyBuilding)));
  const hasUnknownLayouts = record(data.decorLayouts) && ['house', 'home', 'build'].some(zone => Array.isArray(data.decorLayouts[zone]) && data.decorLayouts[zone].some(slot => record(slot) && Array.isArray(slot.placed) && slot.placed.some(p => validPlacementForArchive(p, false, shouldArchive, slot.placed, zone === 'home' ? 'yard' : zone, allowLegacyBuilding))));
  const cornerPlaced = data.live?.companion?.events?.corner?.placed;
  const hasUnknownCorner = Array.isArray(cornerPlaced) && cornerPlaced.some(p => validPlacementForArchive(p, false, shouldArchive, cornerPlaced, 'house', false));
  if (!hasUnknownBag && !hasRestorableArchive && !hasUnknownPlaced && !hasUnknownLayouts && !hasUnknownCorner) return data;

  const next = { ...data };
  const decor = record(data.decor) ? { ...data.decor } : {};
  const archive = record(data.unknownDecorArchive) ? { ...data.unknownDecorArchive } : {};
  const addSafe = (map, id, n) => {
    if (!n) return true;
    const cur = count(map[id]) ? map[id] : 0;
    if (!Number.isSafeInteger(cur + n)) return false;
    map[id] = cur + n;
    return true;
  };
  if (hasRestorableArchive) {
    for (const [id, n] of Object.entries(archive)) {
      if (shouldRestore(id) && count(n)) {
        if (!addSafe(decor, id, n)) return data;
        delete archive[id];
      }
    }
  }
  if (hasUnknownBag) {
    for (const [id, n] of Object.entries(decor)) {
      if (shouldArchive(id) && count(n)) {
        if (!addSafe(archive, id, n)) return data;
        delete decor[id];
      }
    }
  }
  for (const key of ['placed', 'placedIn', 'buildPlaced']) {
    if (!Array.isArray(data[key])) continue;
    const isLegacy = key === 'placed' && legacy;
    const zone = zoneForKey(key);
    if (!data[key].some(p => validPlacementForArchive(p, isLegacy, shouldArchive, data[key], zone, allowLegacyBuilding))) continue;
    const kept = [];
    for (const p of data[key]) {
      if (validPlacementForArchive(p, isLegacy, shouldArchive, data[key], zone, allowLegacyBuilding)) {
        if (!addSafe(archive, p.id, 1)) return data;
      } else {
        kept.push(p);
      }
    }
    next[key] = kept;
  }
  if (hasUnknownLayouts) {
    const nextLayouts = { ...data.decorLayouts };
    for (const zone of ['house', 'home', 'build']) {
      if (!Array.isArray(nextLayouts[zone])) continue;
      const layoutZone = zone === 'home' ? 'yard' : zone;
      nextLayouts[zone] = nextLayouts[zone].map(slot => {
        if (!record(slot) || !Array.isArray(slot.placed) || !slot.placed.some(p => validPlacementForArchive(p, false, shouldArchive, slot.placed, layoutZone, allowLegacyBuilding))) return slot;
        return { ...slot, placed: slot.placed.filter(p => !validPlacementForArchive(p, false, shouldArchive, slot.placed, layoutZone, allowLegacyBuilding)) };
      });
    }
    next.decorLayouts = nextLayouts;
  }
  if (hasUnknownCorner) {
    next.live = {
      ...data.live,
      companion: {
        ...data.live.companion,
        events: {
          ...data.live.companion.events,
          corner: {
            ...data.live.companion.events.corner,
            placed: cornerPlaced.filter(p => !validPlacementForArchive(p, false, shouldArchive, cornerPlaced, 'house', false)),
          },
        },
      },
    };
  }
  if (data.decor !== undefined || Object.keys(decor).length > 0) next.decor = decor;
  if (Object.keys(archive).length > 0) next.unknownDecorArchive = archive;
  else delete next.unknownDecorArchive;
  return next;
}

export function archiveNewerDecorForLegacyServer(data) {
  return migrateUnknownDecor(data, id => validDecorId(id) && (!DECO[id] || POST_308_DECOR_IDS.has(id)));
}

function archiveRecord(value) { return record(value) ? { ...value } : {}; }

// 特殊制作材料是在旧服务端目录之后加入的。旧服务端仍会接受未知的
// 扩展字段，但会拒绝 craftMats/craftEggs/craftPity 里的未知 ID；把这些
// ID 放进独立归档，当前版本识别后再恢复，避免云同步因为新物品失败。
export function migrateUnknownCraft(data, shouldArchiveMat = id => validCraftId(id) && !CRAFT_MAT[id], shouldArchiveEgg = id => validCraftId(id) && !CRAFT_EGG_IDS.has(id), shouldArchivePity = id => validCraftId(id) && !CRAFT_SHOPS.includes(id)) {
  if (!record(data)) return data;
  const rawArchive = data.unknownCraftArchive;
  if (rawArchive !== undefined && !record(rawArchive)) return data;
  if (rawArchive?.mats !== undefined && !record(rawArchive.mats)) return data;
  if (rawArchive?.pity !== undefined && !record(rawArchive.pity)) return data;
  if (rawArchive?.eggs !== undefined && !Array.isArray(rawArchive.eggs)) return data;

  const archive = rawArchive ? { ...rawArchive, mats: archiveRecord(rawArchive.mats), pity: archiveRecord(rawArchive.pity), eggs: [...(rawArchive.eggs || [])] } : { mats: {}, pity: {}, eggs: [] };
  let mats = record(data.craftMats) ? { ...data.craftMats } : data.craftMats;
  let pity = record(data.craftPity) ? { ...data.craftPity } : data.craftPity;
  let eggs = Array.isArray(data.craftEggs) ? [...data.craftEggs] : data.craftEggs;
  let changed = false;
  const add = (map, id, n) => {
    if (!count(n)) return false;
    const current = count(map[id]) ? map[id] : 0;
    if (!Number.isSafeInteger(current + n)) return false;
    map[id] = current + n;
    return true;
  };
  const mergePity = (id, n) => {
    if (!count(n)) return false;
    const current = count(pity?.[id]) ? pity[id] : 0;
    if (pity) pity[id] = Math.max(current, n);
    return true;
  };

  if (record(archive.mats)) {
    for (const [id, n] of Object.entries(archive.mats)) {
      if (CRAFT_MAT[id] && count(n)) {
        if (!record(mats)) {
          if (mats !== undefined) return data;
          // 延迟创建，空归档不会给旧档平白增加新字段。
          // eslint-disable-next-line no-param-reassign
          mats = {};
        }
        if (!add(mats, id, n)) return data;
        delete archive.mats[id]; changed = true;
      }
    }
  }
  if (record(archive.pity)) {
    for (const [id, n] of Object.entries(archive.pity)) {
      if (CRAFT_SHOPS.includes(id) && count(n)) {
        if (!record(pity)) {
          if (pity !== undefined) return data;
          pity = {};
        }
        if (!mergePity(id, n)) return data;
        delete archive.pity[id]; changed = true;
      }
    }
  }
  if (Array.isArray(archive.eggs)) {
    if (eggs === undefined && archive.eggs.some(id => CRAFT_EGG_IDS.has(id))) eggs = [];
    if (eggs !== undefined && !Array.isArray(eggs)) return data;
    if (Array.isArray(eggs)) {
      const kept = [];
      for (const id of archive.eggs) {
        if (CRAFT_EGG_IDS.has(id)) {
          if (!eggs.includes(id)) eggs.push(id);
          changed = true;
        } else kept.push(id);
      }
      archive.eggs = kept;
    }
  }
  if (record(mats)) {
    for (const [id, n] of Object.entries(mats)) {
      if (shouldArchiveMat(id) && count(n)) {
        if (!add(archive.mats, id, n)) return data;
        delete mats[id]; changed = true;
      }
    }
  }
  if (record(pity)) {
    for (const [id, n] of Object.entries(pity)) {
      if (shouldArchivePity(id) && count(n)) {
        if (!add(archive.pity, id, n)) return data;
        delete pity[id]; changed = true;
      }
    }
  }
  if (Array.isArray(eggs)) {
    const kept = [];
    for (const id of eggs) {
      if (shouldArchiveEgg(id)) { archive.eggs.push(id); changed = true; }
      else kept.push(id);
    }
    eggs.splice(0, eggs.length, ...kept);
  }
  if (!changed) return data;
  const next = { ...data };
  if (mats !== undefined) next.craftMats = mats;
  if (pity !== undefined) next.craftPity = pity;
  if (eggs !== undefined) next.craftEggs = eggs;
  if (Object.keys(archive.mats).length || Object.keys(archive.pity).length || archive.eggs.length) next.unknownCraftArchive = archive;
  else delete next.unknownCraftArchive;
  return next;
}

export function archiveNewerItemsForLegacyServer(data) {
  const decor = archiveNewerDecorForLegacyServer(data);
  return migrateUnknownCraft(decor,
    id => validCraftId(id) && (!CRAFT_MAT[id] || POST_308_CRAFT_MAT_IDS.has(id)),
    id => validCraftId(id) && (!CRAFT_EGG_IDS.has(id) || POST_308_CRAFT_EGG_IDS.has(id)),
    id => validCraftId(id) && (!CRAFT_SHOPS.includes(id) || POST_308_CRAFT_SHOPS.has(id)));
}

export function prepareCompatibleSave(data) {
  if (!record(data)) return data;
  let next = data;
  if (record(data.seeds) && Object.hasOwn(data.seeds, 'fertilizer')) {
    const old = data.seeds.fertilizer, current = recorded(data.stats, 'fertilizer');
    // 两个历史位置来自不同领取入口；相加保留尚未消耗的数量。
    // 删除旧键即为迁移标记，反复预览/导入/重载不会再次增加。
    if (count(old) && count(current) && Number.isSafeInteger(old + current) && (data.stats === undefined || record(data.stats))) {
      const seeds = { ...data.seeds }; delete seeds.fertilizer;
      next = { ...data, seeds, stats: { ...(data.stats || {}), fertilizer: old + current } };
    }
  }
  return migrateUnknownCraft(migrateUnknownDecor(migrateMarketOrders(next)));
}
