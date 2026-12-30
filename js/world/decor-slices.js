// 室内/庭院装修切片（对比报告第 21 组 10 项）：只读 data.js 的家具与地板数据，
// 不改 DecorSys 类、不改存档契约；摆放数组统一用存档形态 [{ id, gx, gz, rot }]。
import { DECO, FLOORS } from '../data.js';

// ═══════════ 第 21 组「室内、庭院装修与家具互动」10 项（纯数据/纯函数，不改存档契约）═══════════
// 输入统一用存档形态的摆放数组 [{ id, gx, gz, rot }]；渲染对象由调用方自己映射。

// 1) 家具检索：用途 / 空间 / 风格筛选 + 组合建议（物品多了也能找得到）
export const DECOR_USES = Object.freeze([
  Object.freeze({ id: 'seat', name: '坐具' }), Object.freeze({ id: 'table', name: '桌台' }),
  Object.freeze({ id: 'storage', name: '收纳' }), Object.freeze({ id: 'light', name: '照明' }),
  Object.freeze({ id: 'plant', name: '植物' }), Object.freeze({ id: 'kitchen', name: '厨房' }),
  Object.freeze({ id: 'bath', name: '卫浴' }), Object.freeze({ id: 'decor', name: '装饰' }),
]);
const DECOR_USE_RULES = [
  ['seat', /椅|凳|沙发|坐垫|蒲团|长凳|seat|sofa|chair/],
  ['table', /桌|台|柜|几|table|desk|counter/],
  ['storage', /架|箱|柜|抽屉|篮|shelf|cabinet|drawer/],
  ['light', /灯|烛|光柱|lamp|light|candle/],
  ['plant', /花|草|树|盆栽|藤|plant|flower|tree|pot/],
  ['kitchen', /锅|炉|灶|烤箱|水槽|料理|kitchen|stove|oven|sink/],
  ['bath', /浴|马桶|洗手|镜|bath|toilet|mirror/],
  ['decor', /画|框|地毯|挂|摆件|风铃|frame|rug|carpet|poster/],
];
export function decorTags(item) {
  const id = String(item?.id || ''), name = String(item?.name || '');
  const text = id + name;
  const uses = DECOR_USE_RULES.filter(([, rule]) => rule.test(text)).map(([id2]) => id2);
  const def = DECO[id] || {};
  const space = def.building ? 'build' : def.indoor === 'both' ? 'both' : def.indoor === true ? 'indoor' : 'yard';
  const style = /古|典|雅|金|瓷/.test(name) ? '典雅' : /糖|粉|甜|花/.test(name) ? '甜美' : /木|石|藤|麻|草/.test(name) ? '清新' : /铁|钢|黑|灰|工/.test(name) ? '帅气' : '百搭';
  return { id, name, uses: uses.length ? uses : ['decor'], space, style, size: def.size || [1, 1] };
}
export function decorSearch({ q = '', use = '', space = '', style = '' } = {}) {
  const keyword = String(q || '').trim();
  const rows = Object.keys(DECO)
    .map((id) => decorTags({ id, name: DECO[id].name }))
    .filter((tag) => (!keyword || tag.name.includes(keyword) || tag.id.includes(keyword)))
    .filter((tag) => (!use || tag.uses.includes(use)))
    .filter(tag => !space || space === 'any' || tag.space === space || (['indoor', 'yard'].includes(space) && tag.space === 'both'))
    .filter(tag => !style || tag.style === style || tag.style === '百搭');
  return {
    total: rows.length, rows,
    line: rows.length ? `找到 ${rows.length} 件${use ? '·' + (DECOR_USES.find((entry) => entry.id === use)?.name || use) : ''}${style ? '·' + style : ''}` : '没有符合条件的家具，换个筛选试试',
    suggestion: rows.length ? `同一空间可以先凑 ${rows.slice(0, 3).map((row) => row.name).join(' / ')} 这一组` : '',
  };
}

// 2) 成组编辑：把相邻家具收成小景，可整体移动 / 复制
export function decorGroupFrom(entries = [], seedId = '', { radius = 2 } = {}) {
  const list = (Array.isArray(entries) ? entries : []).filter((entry) => entry && typeof entry.id === 'string');
  const seed = typeof seedId === 'object' ? list.find(entry => entry === seedId) : list.find(entry => entry.id === seedId) || list[0];
  if (!seed) return { entries: [], bounds: null };
  const near = list.filter(entry => (entry.level || 0) === (seed.level || 0)
    && Math.abs(entry.gx - seed.gx) <= radius && Math.abs(entry.gz - seed.gz) <= radius);
  const bounds = decorGroupBounds(near);
  return { seed: seed.id, entries: near, bounds, line: `小景 ${near.length} 件（${bounds.width}×${bounds.depth}）` };
}
export function decorGroupBounds(entries = []) {
  if (!entries.length) return null;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const e of entries) {
    const [w, d] = DECO[e.id]?.size || [1, 1];
    minX = Math.min(minX, e.gx); minZ = Math.min(minZ, e.gz);
    maxX = Math.max(maxX, e.gx + (e.rot % 2 ? d : w) - 1);
    maxZ = Math.max(maxZ, e.gz + (e.rot % 2 ? w : d) - 1);
  }
  return { minX, maxX, minZ, maxZ, width: maxX - minX + 1, depth: maxZ - minZ + 1, cells: entries.length };
}
export function decorGroupClone(entries = [], dx = 0, dz = 0) {
  return (Array.isArray(entries) ? entries : []).map(entry => ({ ...entry, gx: entry.gx + dx, gz: entry.gz + dz, rot: entry.rot || 0 }));
}

// 3) 配色/材质：常用家具给几种统一色系（走既有 swatch 字段，0..10）
export const DECOR_SWATCHES = Object.freeze([
  Object.freeze({ id: 'cream', name: '奶油白', swatch: 1, color: '#f6efe3' }),
  Object.freeze({ id: 'oak', name: '原木棕', swatch: 2, color: '#c9a273' }),
  Object.freeze({ id: 'sage', name: '雾青绿', swatch: 3, color: '#a8c6ad' }),
  Object.freeze({ id: 'blush', name: '浅樱粉', swatch: 4, color: '#f2c6d4' }),
]);
export function decorSwatchFor(itemOrId) {
  const id = typeof itemOrId === 'string' ? itemOrId : itemOrId?.id;
  const tag = decorTags({ id, name: DECO[id]?.name });
  if (tag.style === '典雅') return DECOR_SWATCHES[0];
  if (tag.style === '清新') return DECOR_SWATCHES[2];
  if (tag.style === '甜美') return DECOR_SWATCHES[3];
  return DECOR_SWATCHES[1];
}
export function decorSwatchPatch(entry, swatchId) {
  const swatch = DECOR_SWATCHES.find((item) => item.id === swatchId);
  if (!swatch || !entry) return null;
  return { id: entry.id, gx: entry.gx, gz: entry.gz, rot: entry.rot || 0, swatch: swatch.swatch };
}
export function decorSwatchSummary(entries = []) {
  const counts = {};
  for (const entry of entries) {
    const swatch = DECOR_SWATCHES.find((item) => item.swatch === entry.swatch);
    const key = swatch ? swatch.id : 'cream';
    counts[key] = (counts[key] || 0) + 1;
  }
  const rows = DECOR_SWATCHES.map((swatch) => ({ ...swatch, count: counts[swatch.id] || 0 }));
  return { rows, line: rows.filter((row) => row.count).map((row) => `${row.name}×${row.count}`).join(' · ') || '还没统一色系' };
}

// 4) 房间功能识别：厨房 / 茶角 / 卧室的使用便利性，而不只算美化
const ROOM_RULES = Object.freeze([
  Object.freeze({ id: 'kitchen', name: '厨房', need: ['台面', '炉灶'], match: (tag) => tag.uses.includes('kitchen') || /锅|炉|灶|台/.test(tag.name) }),
  Object.freeze({ id: 'tea', name: '茶角', need: ['桌', '坐具'], match: (tag) => tag.uses.includes('table') || tag.uses.includes('seat') }),
  Object.freeze({ id: 'bedroom', name: '卧室', need: ['床', '照明'], match: (tag) => /床|被|枕/.test(tag.name) || tag.uses.includes('light') }),
  Object.freeze({ id: 'reading', name: '阅读角', need: ['坐具', '照明'], match: (tag) => tag.uses.includes('seat') || /书|架|灯/.test(tag.name) }),
]);
export function roomFunction(entries = []) {
  const tags = entries.map((entry) => decorTags({ id: entry.id, name: DECO[entry.id]?.name }));
  return ROOM_RULES.map((rule) => {
    const items = tags.filter(rule.match);
    const hasSeat = items.some((tag) => tag.uses.includes('seat'));
    const hasLight = items.some((tag) => tag.uses.includes('light'));
    const hasTable = items.some((tag) => tag.uses.includes('table'));
    const comfort = (hasSeat ? 1 : 0) + (hasLight ? 1 : 0) + (hasTable ? 1 : 0);
    const missing = rule.need.filter((need) => !items.some((tag) => tag.name.includes(need) || (need === '坐具' && tag.uses.includes('seat')) || (need === '照明' && tag.uses.includes('light')) || (need === '桌' && tag.uses.includes('table')) || (need === '台面' && tag.uses.includes('table')) || (need === '炉灶' && tag.uses.includes('kitchen')) || (need === '床' && /床/.test(tag.name))));
    return {
      id: rule.id, name: rule.name, count: items.length, comfort,
      ok: items.length >= 2 && comfort >= 2,
      note: items.length ? (missing.length ? `还缺${missing.join('/')}，用起来会绕路` : `${items.length} 件就位，坐下来不用起身`) : '这一区还没有家具',
    };
  });
}

// 5) 小屏精确落点：俯视栅格 + 遮挡提示
export function decorOverhead(entries = [], { cols = 16, rows = 12, cell = 1 } = {}) {
  const grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => '.'));
  for (const entry of entries) {
    const tag = decorTags({ id: entry.id, name: DECO[entry.id]?.name });
    const [rawW, rawD] = tag.size;
    const [w, d] = (entry.rot || 0) % 2 ? [rawD, rawW] : [rawW, rawD];
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
      const gx = Math.floor(entry.gx / cell) + x, gz = Math.floor(entry.gz / cell) + z;
      if (gz >= 0 && gz < rows && gx >= 0 && gx < cols) grid[gz][gx] = entry.id.slice(0, 1).toUpperCase();
    }
  }
  return { cols, rows, lines: grid.map((row) => row.join('')), line: grid.map((row) => row.join('')).join('\n') };
}
export function decorOcclusion(entries = [], gx = 0, gz = 0) {
  const blockers = entries.filter((entry) => {
    const tag = decorTags({ id: entry.id, name: DECO[entry.id]?.name });
    const [w, d] = tag.size;
    const big = w * d >= 4;
    if (!big) return false;
    const rot = (entry.rot || 0) % 2 ? [d, w] : [w, d];
    return gx >= entry.gx && gx < entry.gx + rot[0] && gz >= entry.gz && gz < entry.gz + rot[1];
  });
  return { blocked: blockers.length > 0, by: blockers.map((entry) => DECO[entry.id]?.name || entry.id), line: blockers.length ? `这一格被${blockers.map((entry) => DECO[entry.id]?.name || entry.id).join('、')}挡住，换旁边一格更稳` : '这一格没被大件挡住' };
}

// 6) 方案版本比较：保存前后两版，一键看出增减
export const DECOR_PLAN_LIMIT = 6;
export function decorPlanDiff(before = [], after = []) {
  // 先消去原位不动的同款家具，再逐件配对。两把相同的椅子不应互相算成搬动。
  const keyOf = e => [e.id, e.gx, e.gz, e.rot || 0, e.level || 0].join(',');
  const remaining = new Map(before.map(e => [keyOf(e), e]));
  const newPlaces = after.filter(e => !remaining.delete(keyOf(e)));
  const byType = new Map();
  for (const old of remaining.values()) {
    if (!byType.has(old.id)) byType.set(old.id, []);
    byType.get(old.id).push(old);
  }
  const added = [], moved = [];
  for (const e of newPlaces) (byType.get(e.id)?.pop() ? moved : added).push(e);
  const removed = [...byType.values()].flat();
  return {
    added, removed, moved,
    line: `+${added.length} 件 · −${removed.length} 件 · 挪动 ${moved.length} 件`,
    note: '比较只看位置与朝向，不改动任何一版。',
  };
}

// 7) 连续生活行为：坐下 → 喝茶 → 读书，串成一小段日常
export function decorLifeChain(entries = []) {
  const has = (pattern) => entries.some((entry) => pattern.test(`${DECO[entry.id]?.name || ''}${entry.id}`));
  const steps = [
    { id: 'sit', ok: has(/椅|凳|沙发|坐垫/), text: '先找个坐下的地方' },
    { id: 'tea', ok: has(/茶|杯|壶|桌/), text: '桌上放一杯热的' },
    { id: 'read', ok: has(/书|架|灯/), text: '借着灯看两页书' },
  ];
  const done = steps.filter((step) => step.ok).length;
  return { steps, done, complete: done === steps.length, line: done === steps.length ? '一段完整的日常：坐下、喝茶、读书都能在家具上连起来' : `还差${steps.filter((step) => !step.ok).map((step) => step.text).join('、')}`, note: '这只是提示可连成的小段日常，不额外发奖励。' };
}

// 8) 房间氛围预设：光线 / 声音与布置主题挂钩
export const ROOM_MOODS = Object.freeze([
  Object.freeze({ id: 'warm', name: '暖黄午后', key: 2.4, rim: '#ffd9a8', hemi: 1.1, sfx: 'tick', hint: '适合茶角与阅读角' }),
  Object.freeze({ id: 'bright', name: '清亮早晨', key: 2.9, rim: '#dff0ff', hemi: 1.25, sfx: 'water', hint: '适合厨房与卫浴' }),
  Object.freeze({ id: 'night', name: '夜灯小屋', key: 1.9, rim: '#ffc98a', hemi: 0.85, sfx: 'bell', hint: '适合卧室与小夜灯' }),
]);
export function roomMoodFor(entries = []) {
  const tags = entries.map((entry) => decorTags({ id: entry.id, name: DECO[entry.id]?.name }));
  const lights = tags.filter((tag) => tag.uses.includes('light')).length;
  const plants = tags.filter((tag) => tag.uses.includes('plant')).length;
  const kitchen = tags.filter((tag) => tag.uses.includes('kitchen')).length;
  const mood = lights >= 2 && kitchen === 0 ? 'night' : kitchen > 0 || plants === 0 ? 'bright' : 'warm';
  return { ...ROOM_MOODS.find((item) => item.id === mood), lights, plants, kitchen, line: `这套布置更像「${ROOM_MOODS.find((item) => item.id === mood).name}」` };
}
export function roomMoodStyle(moodId = 'warm') {
  const mood = ROOM_MOODS.find((item) => item.id === moodId) || ROOM_MOODS[0];
  return { '--room-key': String(mood.key), '--room-rim': mood.rim, '--room-hemi': String(mood.hemi), 'data-room-mood': mood.id, sfx: mood.sfx };
}

// 9) 整屋作品：平面缩略图 + 家具清单 + 照片位
export function houseWorkSheet(entries = [], floorMap = {}, { cols = 16, rows = 12 } = {}) {
  const overhead = decorOverhead(entries, { cols, rows });
  const counts = {};
  for (const entry of entries) {
    const name = DECO[entry.id]?.name || entry.id;
    counts[name] = (counts[name] || 0) + 1;
  }
  const list = Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  const floors = Object.keys(floorMap || {}).length;
  return {
    thumbnail: overhead.lines, items: list, floors,
    title: `整屋作品 · ${entries.length} 件家具 · ${floors} 块地板`,
    photoSlot: '留一个合影位：装修完成后可以在屋里拍一张',
    line: `${entries.length} 件家具、${list.length} 种款式、${floors} 块地板`,
    note: '缩略图只是平面示意，导出为本地图片，不上传也不评分。',
  };
}

// 10) 居民主题委托：让居民按主题提要求，而不是不断提高价格门槛
export const RESIDENT_DECOR_COMMISSIONS = Object.freeze([
  Object.freeze({ npc: 'nuo', name: '小桃', theme: '茶角', want: '一个能坐下来的茶角', like: /茶|桌|椅|壶/, line: '我想坐在窗边喝茶，桌子旁边要有椅子。' }),
  Object.freeze({ npc: 'he', name: '青禾', theme: '植物角', want: '一排放得下的绿植', like: /花|草|盆|树|架/, line: '给我留一块放花盆的地方吧，别贴墙太死。' }),
  Object.freeze({ npc: 'xu', name: '阿絮', theme: '衣帽角', want: '一面能挂衣服的墙', like: /柜|架|镜|衣|屏/, line: '换衣服的地方要有镜子和能挂的杆子。' }),
  Object.freeze({ npc: 'man', name: '小满', theme: '烘焙角', want: '能揉面的台面', like: /台|桌|炉|柜/, line: '台面别太低，揉面要用力气的。' }),
]);
export function decorCommissionFor(npcId, entries = []) {
  const commission = RESIDENT_DECOR_COMMISSIONS.find((item) => item.npc === npcId) || RESIDENT_DECOR_COMMISSIONS[0];
  const matched = entries.filter((entry) => commission.like.test(`${DECO[entry.id]?.name || ''}${entry.id}`));
  const done = matched.length >= 2;
  return {
    ...commission, matched: matched.length, done,
    line: done ? `${commission.name}看了很满意：${commission.theme}已经有 ${matched.length} 件` : `${commission.name}还在等：${commission.line}（现在 ${matched.length} 件）`,
    note: '居民委托只给一句反馈，不额外发奖励，也不改装修价格。',
  };
}
