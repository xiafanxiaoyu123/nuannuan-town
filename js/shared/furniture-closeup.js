// 家具特写的纯数据层：哪些家具有拟真特写、书架分层、书脊尺寸、唱片旋律、炉火档位、窗外天色与泡茶步骤。
// 不读 DOM、不碰存储；状态一律由调用方传入。特写里的持久状态仍写 S.live.homeLife.ambience，不新增存档字段。

// 家具 id → 特写场景。没登记的家具继续走原来的气泡/面板。
export const CLOSEUP_OF = Object.freeze({
  bookshelf: 'shelf',
  tv: 'tv',
  gramophone: 'record', musicbox: 'record', sd_phono: 'record',
  fireplace: 'hearth',
  windowseat: 'window',
  coffee: 'tea', teacart: 'tea', sideboard: 'tea',
});
export const closeupOf = (id) => CLOSEUP_OF[id] || null;

// ——— 书架：按分类分层，每层最多 5 本竖放 ———
export const SHELF_PER_LAYER = 5;
const CATEGORY_LABEL = Object.freeze({ novel: '长篇风物小说', essay: '床头随笔' });
const LAYER_NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];

// 同一分类连续排列，跨分类另起一层，让“这一层是什么书”一眼可读。
export function shelfLayers(books, perLayer = SHELF_PER_LAYER) {
  const layers = [];
  for (const category of ['novel', 'essay']) {
    const list = books.filter((b) => (b.category === 'novel' ? 'novel' : 'essay') === category);
    for (let i = 0; i < list.length; i += perLayer) layers.push({ category, books: list.slice(i, i + perLayer) });
  }
  return layers.map((layer, index) => ({
    ...layer, index,
    label: `第${LAYER_NUM[index] || index + 1}层 · ${CATEGORY_LABEL[layer.category]}`,
  }));
}

// 书脊高矮与厚薄由书 id 稳定推出：每次打开同一本书都长一个样，不随机抖动。
function hashOf(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}
export function spineShape(book) {
  const h = hashOf(book.id), pages = book.pages?.length || 6;
  return {
    height: 78 + (h % 17),                                   // 占书格高度的百分比
    width: Math.min(4.8, 3 + pages * 0.07 + ((h >> 5) % 5) * 0.14), // rem，页数越多越厚
    band: ['gold', 'cream', 'none'][(h >> 9) % 3],           // 书脊烫金/米色腰封
  };
}
// 每层书旁放一件 CSS 画的小摆设（盆栽/蜡烛/大喵摆件/贝壳/沙漏），书格不会像货架一样空。
export const SHELF_TRINKETS = Object.freeze(['plant', 'candle', 'momo', 'shell', 'hourglass']);

// ——— 电视 ———
export const TV_OFF = '';
export const tvKnobAngle = (channels, id) => {
  const i = channels.findIndex((c) => c.id === id);
  return i < 0 ? -60 : -30 + i * (60 / Math.max(1, channels.length - 1));
};

// ——— 唱片机：每首曲子是一段可循环的短旋律（半音数，相对 C5），由木琴采样实时演奏 ———
export const RECORD_LOOKS = Object.freeze({
  dusk: { label: '黄昏的走廊', sleeve: '#d98b5f', bpm: 84, notes: [0, 4, 7, 9, 7, 4, 2, 4, 0, -3, 0, 2] },
  rain: { label: '雨落在瓦上', sleeve: '#6f8fae', bpm: 72, notes: [7, 5, 3, 5, 7, 7, 7, 5, 5, 5, 3, 0] },
  star: { label: '星光小曲', sleeve: '#8f7bc2', bpm: 96, notes: [0, 0, 7, 7, 9, 9, 7, 5, 5, 4, 4, 2] },
});
export const recordLook = (id) => RECORD_LOOKS[id] || RECORD_LOOKS.dusk;
export const noteHz = (semi) => 523.25 * Math.pow(2, semi / 12);

// ——— 壁炉：0 余烬 · 1 小火 · 2 旺火；“靠近取暖”仍是存档里的 ambience.fire ———
export const FIRE_LEVELS = Object.freeze([
  { id: 0, label: '余烬', line: '炭还红着，屋里只剩一点点暖意' },
  { id: 1, label: '小火', line: '火苗不高，正好能听见柴火慢慢裂开' },
  { id: 2, label: '旺火', line: '火舌舔着烟道，地板被照出一大块橘色' },
]);
export const fireAfterLog = (level) => Math.min(FIRE_LEVELS.length - 1, level + 1);

// ——— 飘窗：按游戏时钟与季节画窗外 ———
const SKY = Object.freeze([
  { from: 5, to: 8, id: 'dawn', label: '清晨', top: '#f7c9a9', bottom: '#fde9cf', body: 'sun' },
  { from: 8, to: 17, id: 'day', label: '白昼', top: '#8ec5ea', bottom: '#d9efff', body: 'sun' },
  { from: 17, to: 20, id: 'dusk', label: '黄昏', top: '#c97a8a', bottom: '#f6c48d', body: 'sun' },
  { from: 20, to: 29, id: 'night', label: '星夜', top: '#1f2b52', bottom: '#4a4f7d', body: 'moon' },
]);
export function windowSky(hour) {
  const h = ((Math.floor(Number(hour) || 0) % 24) + 24) % 24, hh = h < 5 ? h + 24 : h;
  return SKY.find((s) => hh >= s.from && hh < s.to) || SKY[1];
}
export const SEASON_DRIFT = Object.freeze({
  spring: { particle: 'petal', line: '樱花瓣贴着玻璃滑下去' },
  summer: { particle: 'glint', line: '暑气在窗外晃，蝉声隔着玻璃也听得见' },
  autumn: { particle: 'leaf', line: '一片叶子打着旋落在窗台上' },
  winter: { particle: 'snow', line: '雪落得很慢，玻璃上起了一层薄雾' },
});

// ——— 泡茶：选茶叶 → 温杯 → 注水 → 闷泡 → 出汤 → 喝一口 ———
export const TEA_LEAVES = Object.freeze([
  { id: 'black', label: '海湾红茶', liquor: '#b5552e', note: '汤色红亮，带一点蜜香' },
  { id: 'herb', label: '花草茶', liquor: '#e3a64a', note: '洋甘菊和一小撮薰衣草' },
  { id: 'matcha', label: '抹茶', liquor: '#7fa65a', note: '刷出细细的绿色泡沫' },
]);
export const teaLeaf = (id) => TEA_LEAVES.find((t) => t.id === id) || TEA_LEAVES[0];
export const TEA_STEPS = Object.freeze([
  { id: 'warm', label: '温杯', verb: '用热水温一下杯子', fill: 0 },
  { id: 'pour', label: '注水', verb: '往壶里注入热水', fill: 0 },
  { id: 'steep', label: '闷泡', verb: '盖上壶盖等一会儿', fill: 0, waitMs: 1600 },
  { id: 'serve', label: '出汤', verb: '把茶倒进杯里', fill: 0.78 },
  { id: 'sip', label: '喝一口', verb: '捧起杯子喝第一口', fill: 0.5 },
]);
export const teaFillAt = (step) => TEA_STEPS.slice(0, step).reduce((v, s) => (s.fill ? s.fill : v), 0);

// 只接受当前步骤。重复点按、提前尝试和完成后的互动都不会越级。
export const advanceFlow = (flow, steps, stepId) => {
  const done = Number(flow) || 0;
  return steps[done] && steps[done].id === stepId ? done + 1 : done;
};
