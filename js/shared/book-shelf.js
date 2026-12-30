// 海湾书架的派生层：阅读偏好、书签、关键发现、手账、陈列位、访客研究、旧物闭环。
// 纯数据与纯函数：不读 DOM、不碰存储、不 import 任何运行时模块，状态一律由调用方传入。
// 存档只写 state.live.book 下新增的可选数字子表（save-format 对 live.book 每个键按 numberMap 校验）。
// 旧档没有这些子表时，读路径全部返回默认值，不补键、不抛错。

export const BOOK_IDS = Object.freeze([
  'novel_mist_beacon',
  'novel_swan_thread',
  'novel_stone_oven',
  'novel_paper_crane',
  'novel_greenhouse_seasons',
  'novel_nikki_night_tales',
  'essay_window_seasons',
  'essay_cabin_blank',
  'essay_momo_snacks',
  'novel_lakeside_nocturne',
  'novel_scrapbook_secret',
  'novel_seabreeze_blueprint',
  'novel_dye_rainbow_canyon',
  'essay_night_watch_tea',
  'essay_lute_and_rain',
]);

export const READER_LIMITS = Object.freeze({ bookmarks: 5, logSlots: 3, showcaseSlots: 3, searchResults: 12 });

// 15 本书的稳定身份副本（标题与 relatedNpc 以 home-interactions 的书库为准，QA 断字对齐）。
// 居民档案与图鉴从这里拿标题，不反向依赖阅读器模块。
export const BOOK_META = Object.freeze([
  Object.freeze({ id: 'novel_mist_beacon', title: '《雾海航标与第七盏鲸油灯》', shortTitle: '雾海航标与第七盏鲸油灯', relatedNpc: 'shi', category: 'novel', spineColor: '#3a6b88' }),
  Object.freeze({ id: 'novel_swan_thread', title: '《天鹅亭的最后一根金粉线》', shortTitle: '天鹅亭的最后一根金粉线', relatedNpc: 'xu', category: 'novel', spineColor: '#8e5a78' }),
  Object.freeze({ id: 'novel_stone_oven', title: '《凌晨四点半的石窑恋曲》', shortTitle: '凌晨四点半的石窑恋曲', relatedNpc: 'man', category: 'novel', spineColor: '#b0663f' }),
  Object.freeze({ id: 'novel_paper_crane', title: '《千愿巨树下的折纸信差》', shortTitle: '千愿巨树下的折纸信差', relatedNpc: 'nonoy', category: 'novel', spineColor: '#5b7f9e' }),
  Object.freeze({ id: 'novel_greenhouse_seasons', title: '《花语小筑温室的慢养四季》', shortTitle: '花语小筑温室的慢养四季', relatedNpc: 'he', category: 'novel', spineColor: '#5f8a5a' }),
  Object.freeze({ id: 'novel_nikki_night_tales', title: '《大喵与暖暖的海湾奇想夜话》', shortTitle: '大喵与暖暖的海湾奇想夜话', relatedNpc: 'laila', category: 'novel', spineColor: '#c08a3e' }),
  Object.freeze({ id: 'essay_window_seasons', title: '《一扇窗的四季》', shortTitle: '一扇窗的四季', relatedNpc: 'he', category: 'essay', spineColor: '#9a8b6f' }),
  Object.freeze({ id: 'essay_cabin_blank', title: '《给小屋留一点空白》', shortTitle: '给小屋留一点空白', relatedNpc: 'xu', category: 'essay', spineColor: '#7d6f63' }),
  Object.freeze({ id: 'essay_momo_snacks', title: '《大喵的点心笔记》', shortTitle: '大喵的点心笔记', relatedNpc: 'man', category: 'essay', spineColor: '#b98a5e' }),
  Object.freeze({ id: 'novel_lakeside_nocturne', title: '《湖心亭的第七根银弦》', shortTitle: '湖心亭的第七根银弦', relatedNpc: 'qi', category: 'novel', spineColor: '#4c5f8a' }),
  Object.freeze({ id: 'novel_scrapbook_secret', title: '《小桃的七彩剪报与集市密语》', shortTitle: '小桃的七彩剪报与集市密语', relatedNpc: 'nuo', category: 'novel', spineColor: '#d46a84' }),
  Object.freeze({ id: 'novel_seabreeze_blueprint', title: '《海风工坊岛的空白蓝图》', shortTitle: '海风工坊岛的空白蓝图', relatedNpc: 'shi', category: 'novel', spineColor: '#4b7a78' }),
  Object.freeze({ id: 'novel_dye_rainbow_canyon', title: '《奇想染坊的彩虹拉链峡谷》', shortTitle: '奇想染坊的彩虹拉链峡谷', relatedNpc: 'xu', category: 'novel', spineColor: '#9b5d96' }),
  Object.freeze({ id: 'essay_night_watch_tea', title: '《夜航人的姜汁红茶》', shortTitle: '夜航人的姜汁红茶', relatedNpc: 'shi', category: 'essay', spineColor: '#6b7d8c' }),
  Object.freeze({ id: 'essay_lute_and_rain', title: '《屋檐雨声与三分拍》', shortTitle: '屋檐雨声与三分拍', relatedNpc: 'qi', category: 'essay', spineColor: '#73708a' }),
]);

export function booksForNpc(npcId) {
  return BOOK_META.filter((b) => b.relatedNpc === npcId);
}

export const FONT_STEPS = Object.freeze([
  { v: 1, label: '小', size: '.86rem' },
  { v: 2, label: '标准', size: '.96rem' },
  { v: 3, label: '大', size: '1.08rem' },
]);
export const LINE_STEPS = Object.freeze([
  { v: 1, label: '紧凑', height: 1.7 },
  { v: 2, label: '标准', height: 1.95 },
  { v: 3, label: '宽松', height: 2.25 },
]);
export const PAPER_STEPS = Object.freeze([
  { v: 0, label: '纸白' },
  { v: 1, label: '柔暗' },
]);

const stepOf = (list, value, fallback) => {
  const hit = list.find((s) => s.v === value);
  return hit || list.find((s) => s.v === fallback) || list[0];
};

function store(state, create) {
  if (!state || typeof state !== 'object') return null;
  if (!state.live || typeof state.live !== 'object') {
    if (!create) return null;
    state.live = {};
  }
  if (!state.live.book || typeof state.live.book !== 'object') {
    if (!create) return null;
    state.live.book = {};
  }
  return state.live.book;
}

function submap(state, name, create) {
  const book = store(state, create);
  if (!book) return null;
  if (!book[name] || typeof book[name] !== 'object' || Array.isArray(book[name])) {
    if (!create) return null;
    book[name] = {};
  }
  return book[name];
}

const count = (v) => (Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

// ——— 阅读偏好：字号 / 行距 / 纸色 ———
export function readerPrefs(state) {
  const prefs = submap(state, 'bpref', false) || {};
  return {
    font: stepOf(FONT_STEPS, count(prefs.f), 2).v,
    line: stepOf(LINE_STEPS, count(prefs.l), 2).v,
    paper: count(prefs.p) >= 1 ? 1 : 0,
  };
}

export function setReaderPref(state, key, value) {
  const map = submap(state, 'bpref', true);
  const field = key === 'font' ? 'f' : key === 'line' ? 'l' : key === 'paper' ? 'p' : '';
  if (!map || !field) return { ok: false, prefs: readerPrefs(state) };
  const allowed = field === 'f' ? FONT_STEPS.map((s) => s.v) : field === 'l' ? LINE_STEPS.map((s) => s.v) : [0, 1];
  if (!allowed.includes(value)) return { ok: false, prefs: readerPrefs(state) };
  map[field] = value;
  return { ok: true, prefs: readerPrefs(state) };
}

export function readerStyle(state) {
  const prefs = readerPrefs(state);
  const paper = stepOf(PAPER_STEPS, prefs.paper, 0);
  return {
    font: stepOf(FONT_STEPS, prefs.font, 2),
    line: stepOf(LINE_STEPS, prefs.line, 2),
    paper,
    page: paper.v === 1
      ? { background: '#faeaf0', color: '#752c4e', borderColor: 'rgba(196,118,154,.34)', shadow: 'inset 0 0 18px rgba(198,120,156,.14)' }
      : { background: '#fffdf8', color: '#7d2d52', borderColor: 'rgba(214,138,172,.26)', shadow: 'inset 0 0 18px rgba(232,162,190,.09)' },
  };
}

// ——— 手动书签（每本最多 5 个） ———
const markKey = (bookIndex, page) => `b${count(bookIndex)}p${count(page)}`;

export function manualBookmarks(state, bookIndex) {
  const map = submap(state, 'bmk', false);
  if (!map) return [];
  const prefix = `b${count(bookIndex)}p`;
  return Object.keys(map)
    .filter((key) => key.startsWith(prefix))
    .map((key) => count(Number(key.slice(prefix.length))))
    .filter((page, i, list) => list.indexOf(page) === i)
    .sort((a, b) => a - b);
}

export function toggleBookmark(state, bookIndex, page) {
  const map = submap(state, 'bmk', true);
  const list = manualBookmarks(state, bookIndex);
  if (!map) return { ok: false, on: false, list };
  const key = markKey(bookIndex, page);
  if (map[key]) { delete map[key]; return { ok: true, on: false, list: manualBookmarks(state, bookIndex), message: '已取下这枚书签' }; }
  if (list.length >= READER_LIMITS.bookmarks) return { ok: false, on: false, list, message: `一本最多夹 ${READER_LIMITS.bookmarks} 枚书签，先取下一枚吧` };
  map[key] = 1;
  return { ok: true, on: true, list: manualBookmarks(state, bookIndex), message: '夹好书签，回来就能翻到这一页' };
}

// ——— 继续阅读：最近读到的书与页 ———
export function lastRead(state) {
  const map = submap(state, 'last', false) || {};
  const book = count(map.b);
  const page = count(map.p);
  if (map.b === undefined) return null;
  return { book: Math.min(BOOK_IDS.length - 1, book), page };
}

// 最近一页额外保留正文字符位置。换页不沿用，旧档和其他页仍按各自的百分比恢复。
export function rememberRead(state, bookIndex, page, offset) {
  const map = submap(state, 'last', true);
  if (!map) return null;
  const b = Math.min(BOOK_IDS.length - 1, count(bookIndex)), p = count(page);
  if (map.b !== b || map.p !== p) delete map.c;
  map.b = b;
  map.p = p;
  if (Number.isSafeInteger(offset) && offset >= 0) map.c = offset;
  return Number.isSafeInteger(map.c) && map.c >= 0 ? map.c : null;
}

// ——— 页内位置恢复（按滚动百分比，正文仍是整页文本节点） ———
const paraKey = (bookIndex, page) => `b${count(bookIndex)}p${count(page)}`;

export function paragraphPercent(state, bookIndex, page) {
  const map = submap(state, 'para', false);
  if (!map) return 0;
  return Math.min(100, count(map[paraKey(bookIndex, page)]));
}

export function saveParagraphPercent(state, bookIndex, page, percent) {
  const map = submap(state, 'para', true);
  if (!map) return 0;
  const value = Math.min(100, count(percent));
  map[paraKey(bookIndex, page)] = value;
  return value;
}

// ——— 书内检索 ———
function snippetAt(text, index, keyword) {
  const before = 18;
  const start = Math.max(0, index - before);
  return (start > 0 ? '…' : '') + text.slice(start, index + keyword.length + 24).replace(/\s+/g, ' ') + '…';
}

export function searchBook(book, keyword, limit = READER_LIMITS.searchResults) {
  const word = String(keyword || '').trim();
  if (!book || !word || !Array.isArray(book.pages)) return [];
  const lower = word.toLowerCase();
  const hits = [];
  book.pages.forEach((text, page) => {
    const source = String(text || '');
    const index = source.toLowerCase().indexOf(lower);
    if (index < 0) return;
    const meta = book.pageMeta?.[page] || {};
    hits.push({
      bookIndex: book.index,
      page,
      offset: index,
      chapterTitle: meta.chapterTitle || '',
      pageInChapter: meta.pageInChapter || page + 1,
      totalInChapter: meta.totalInChapter || 1,
      snippet: snippetAt(source, index, source.slice(index, index + word.length)),
    });
  });
  return hits.slice(0, Math.max(1, count(limit) || READER_LIMITS.searchResults));
}

export function searchLibrary(books, keyword, limit = READER_LIMITS.searchResults) {
  if (!Array.isArray(books)) return [];
  const out = [];
  for (const book of books) {
    for (const hit of searchBook(book, keyword, 3)) out.push({ ...hit, bookTitle: book.shortTitle || book.title || '' });
    if (out.length >= limit) break;
  }
  return out.slice(0, Math.max(1, count(limit) || READER_LIMITS.searchResults));
}

// ——— 关键发现：每本 3 条，读到对应页面即可记下 ———
export const BOOK_FINDINGS = Object.freeze({
  novel_mist_beacon: Object.freeze([
    Object.freeze({ id: 'mist_lamp_rule', chapterIndex: 0, pageInChapter: 0, title: '七盏灯的规矩', text: '灯标船平时只挂两白一红三盏；七盏全亮会烧掉半个月燃料，还会让灯标船变成风暴眼里唯一不能动的靶子。' }),
    Object.freeze({ id: 'mist_compass', chapterIndex: 1, pageInChapter: 0, title: '磁暴雾里的罗盘', text: '海底奇想结晶碎脉被大潮挤压，咸雾带上静电，磁罗盘在雾里会像被看不见的丝线扯着乱转。' }),
    Object.freeze({ id: 'mist_seventh', chapterIndex: 2, pageInChapter: 0, title: '二十斤的第七盏', text: '石头背着二十斤黄铜风暴灯爬上十二米主桅，靠人力旋转反射镜，把光柱打进梳齿滩北侧的死角。' }),
  ]),
  novel_swan_thread: Object.freeze([
    Object.freeze({ id: 'swan_no_name', chapterIndex: 0, pageInChapter: 0, title: '不许绣名字的人台', text: '云端羽翼的幕后绣娘不许在衣服内衬绣自己的名字缩写，所有的荣光都归台前挂名的设计师。' }),
    Object.freeze({ id: 'swan_half_millimeter', chapterIndex: 1, pageInChapter: 0, title: '半毫米的余量', text: '科琳娜母亲缝的浅青棉裙，领口袖口每针都特意留了半毫米，好让唱歌的人深吸气时胸口不会发紧。' }),
    Object.freeze({ id: 'swan_scissors', chapterIndex: 2, pageInChapter: 0, title: '剪开的恒温绣房', text: '阿絮交还银顶针，只取走工钱抵扣的那小半轴晨曦金粉线，从不见太阳的地下绣房走了出来。' }),
  ]),
  novel_stone_oven: Object.freeze([
    Object.freeze({ id: 'oven_old_dough', chapterIndex: 0, pageInChapter: 0, title: '会呼吸的老面种', text: '粗陶瓮里的老面种「咕噜」传了二十年，凌晨四点半的第一缕焦糖黄油香就是它在呼吸。' }),
    Object.freeze({ id: 'oven_body_heat', chapterIndex: 1, pageInChapter: 0, title: '冻雨夜的体温', text: '冻雨夜没有客人，小满把陶瓮抱到石窑余温砖台上，用自己最厚实的羊毛披肩裹住它。' }),
    Object.freeze({ id: 'oven_blind_box', chapterIndex: 2, pageInChapter: 0, title: '窗台的深夜盲盒', text: '打烊后临街木窗外留两三只油纸面包和一盏小马灯，木牌写着「给晚归的人，无需付钱」。' }),
  ]),
  novel_paper_crane: Object.freeze([
    Object.freeze({ id: 'crane_1001', chapterIndex: 0, pageInChapter: 0, title: '卡在树洞的第一千零一封信', text: '写信人落笔时犹豫了一下，奇想魔力就不够纯粹，纸鹤会卡在千愿巨树的树洞深处。' }),
    Object.freeze({ id: 'crane_windsock', chapterIndex: 1, pageInChapter: 0, title: '起降坪的风向标', text: '诺诺伊请石头测算四季海风，才在高地上立起第一座不会被乱流掀翻的纸鹤起降坪。' }),
    Object.freeze({ id: 'crane_storm', chapterIndex: 3, pageInChapter: 0, title: '雷云里的静心草露', text: '海上雷暴切断电报线，普通巨型纸鹤翅膀上的奇想导电涂料会被闪电击穿，急件只能另想办法。' }),
  ]),
  novel_greenhouse_seasons: Object.freeze([
    Object.freeze({ id: 'green_soft_scissors', chapterIndex: 0, pageInChapter: 0, title: '包软布的剪刀', text: '温室不用化肥催花，连修剪的剪刀都包着一层软布；青禾说根须记得人走近时的脚步和呼吸。' }),
    Object.freeze({ id: 'green_rose_moon', chapterIndex: 1, pageInChapter: 0, title: '月光喂大的玫瑰', text: '星光玫瑰白日里只是灰绿的白玫瑰，到了农历十五前后海上升明月的夜里，花瓣边缘才浮出淡金荧光。' }),
    Object.freeze({ id: 'green_dew_rosemary', chapterIndex: 2, pageInChapter: 0, title: '白露迷迭香', text: '秋分一过草叶结白露，是采收白露迷迭香和晚霞鼠尾草的时候，指腹一摩挲就放出松针混泥土的香。' }),
  ]),
  novel_nikki_night_tales: Object.freeze([
    Object.freeze({ id: 'nikki_food_report', chapterIndex: 0, pageInChapter: 0, title: '大喵的考察报告', text: '扉页写明大喵是「首席总监修兼美食品鉴官」，报酬是两串小桃集市特供的蜜汁烤五花肉。' }),
    Object.freeze({ id: 'nikki_tuning_fork', chapterIndex: 1, pageInChapter: 0, title: '三枚音叉的诗', text: '晨雾散去的桅杆在石头那里，晒暖的蓝布在阿絮那里，带甜味的炉火在小满的面包房。' }),
    Object.freeze({ id: 'nikki_music_box', chapterIndex: 3, pageInChapter: 0, title: '温感蜡封的第二重奏', text: '八音盒底座藏着一层要借篝火温度才显影的温感蜡封，浮出十年前老镇长留下的五线谱。' }),
  ]),
  essay_window_seasons: Object.freeze([
    Object.freeze({ id: 'window_spring', chapterIndex: 0, pageInChapter: 0, title: '先碰到窗帘的风', text: '春天的风总是先碰到窗帘，再把花香送进屋里；窗台一只白瓷水杯就能接住整片清晨的微光。' }),
    Object.freeze({ id: 'window_summer', chapterIndex: 0, pageInChapter: 1, title: '树影下的椅子', text: '夏天的午后把椅子挪到树影下，蝉鸣混着钓场风铃，翻书的手指会自己停下来。' }),
    Object.freeze({ id: 'window_winter_lamp', chapterIndex: 0, pageInChapter: 2, title: '桌角的小灯', text: '秋冬点起桌角的小灯，屋子就像刚出炉的面包一样暖；炉火哔剥响着，窗格就是最安心的港湾。' }),
  ]),
  essay_cabin_blank: Object.freeze([
    Object.freeze({ id: 'blank_corner', chapterIndex: 0, pageInChapter: 0, title: '留一角的桌子', text: '新搬来的桌子不必急着塞满，留出一角放今天摘下的小花；眼睛和心灵都需要能停下来深呼吸的角落。' }),
    Object.freeze({ id: 'blank_sunlight', chapterIndex: 0, pageInChapter: 1, title: '给阳光跳舞的地板', text: '阳光从上午十点移到下午四点，在木地板上画出缓慢移动的金色菱形；那块不被家具遮挡的地板是留给阳光的舞台。' }),
    Object.freeze({ id: 'blank_home', chapterIndex: 0, pageInChapter: 2, title: '留下脚步的房间', text: '房间留下你的脚步、茶香和灯光，它就真正变成了家；最好的布置不是昂贵摆件，而是推门进来时那一把属于自己的椅子。' }),
  ]),
  essay_momo_snacks: Object.freeze([
    Object.freeze({ id: 'momo_croissant', chapterIndex: 0, pageInChapter: 0, title: '三分钟的海盐牛角', text: '闻到黄油香就要往樱花巷冲刺：刚出炉三分钟内的海盐牛角包，酥皮掉渣的声音是全海湾最伟大的交响乐。' }),
    Object.freeze({ id: 'momo_honey_tea', chapterIndex: 0, pageInChapter: 1, title: '蜂蜜茶与沙发', text: '热蜂蜜茶配酥脆曲奇最适合配小屋沙发，加半片青禾种的鲜柠檬和一朵干桂花，大喵愿意端坐一下午。' }),
    Object.freeze({ id: 'momo_rest', chapterIndex: 0, pageInChapter: 2, title: '最后一页的叮嘱', text: '最后一页画着圆滚滚的茶壶和两只焦糖布丁，旁边写着「吃饱了才有力气去收集下一颗奇想星」。' }),
  ]),
  novel_lakeside_nocturne: Object.freeze([
    Object.freeze({ id: 'nocturne_silver_crane', chapterIndex: 0, pageInChapter: 1, title: '阁楼的银箔纸鹤', text: '年轻时的七弦与折纸艺人乔万尼同住千愿巨树下的阁楼，乔万尼常在七弦写废的五线谱背面折出银箔纸鹤。' }),
    Object.freeze({ id: 'nocturne_silver_gull', chapterIndex: 1, pageInChapter: 1, title: '银鸥号甲板的琴声', text: '白鲸夜雾那晚，七弦站在迷航的银鸥号甲板上拨响六弦琴安抚哭泣的孩童，直到外礁亮起石头点亮的第七盏灯。' }),
    Object.freeze({ id: 'nocturne_seventh_string', chapterIndex: 2, pageInChapter: 1, title: '断弦的微风绿野', text: '科琳娜返场清唱的《母亲的微风绿野》，原本是七弦用崩断的第七根纯银琴弦为牧羊人母亲谱写的摇篮曲。' }),
  ]),
  novel_scrapbook_secret: Object.freeze([
    Object.freeze({ id: 'scrap_cloud_fabric', chapterIndex: 0, pageInChapter: 0, title: '第一页的云影碎布', text: '小桃剪报册的第一页贴着阿絮送她的海雾云影染碎绸，对着太阳举起来能看见星梦裁缝铺窗外的朝霞。' }),
    Object.freeze({ id: 'scrap_blindbox_scone', chapterIndex: 2, pageInChapter: 0, title: '盲盒里的桂花司康', text: '小桃每次天没亮去集市帮忙摆摊，都会路过麦香面包房的木窗盲盒，用一枚压平的糖纸换走热腾腾的司康。' }),
    Object.freeze({ id: 'scrap_twelfth_skewer', chapterIndex: 3, pageInChapter: 1, title: '第十二串五花肉真相', text: '大喵弄丢的第十二串烤五花肉其实是帮小桃追糖纸时掉进了渔网，小桃悄悄请小满补烤了半串替大喵保密。' }),
  ]),
  novel_seabreeze_blueprint: Object.freeze([
    Object.freeze({ id: 'blueprint_hull_ribs', chapterIndex: 0, pageInChapter: 1, title: '退役灯船的肋木', text: '退役的第七号灯标船拆解后，十八根浸满海盐与桐油的老橡木船肋被建镇工匠用来搭起了海风岛首座栈桥。' }),
    Object.freeze({ id: 'blueprint_three_forks', chapterIndex: 3, pageInChapter: 1, title: '三枚音叉的契约', text: '老船长将船首像下的珍珠母贝八音盒埋入礁石滩，把C、E、G三枚黄铜音叉分别交给守潮人、裁缝与园丁保管。' }),
    Object.freeze({ id: 'blueprint_blank_corner', chapterIndex: 4, pageInChapter: 0, title: '留给后来者的蓝图', text: '海风工坊岛图纸右下角特意留出一片未画格线的空白，批注写着要把最后一座小院留给带着奇想星而来的旅人。' }),
  ]),
  novel_dye_rainbow_canyon: Object.freeze([
    Object.freeze({ id: 'canyon_ancient_vat', chapterIndex: 0, pageInChapter: 1, title: '峡谷底的古染池', text: '奇想染坊所在的彩虹拉链峡谷底部，保留着百年前织染匠人用火山温石砌成的七口阶梯式天然矿物染池。' }),
    Object.freeze({ id: 'canyon_mist_mordant', chapterIndex: 2, pageInChapter: 0, title: '不怕海雾的花染', text: '阿絮与青禾用白露迷迭香蒸馏水调和明矾媒染剂，终于让花语小筑的四季花瓣在潮湿海雾里也不会褪色。' }),
    Object.freeze({ id: 'canyon_beeswax_lacquer', chapterIndex: 3, pageInChapter: 1, title: '防雷蜂蜡苏木漆', text: '阿絮与诺诺伊用苏木红芯、向日葵油与野蜂蜡熬出的防雷涂布漆，在三天后的双子飓风夜护住了三十六只纸鹤。' }),
  ]),
  essay_night_watch_tea: Object.freeze([
    Object.freeze({ id: 'watch_ginger_pouch', chapterIndex: 0, pageInChapter: 0, title: '守夜亭的姜草香囊', text: '青禾每年立冬都会给栈桥守夜亭送去装满干姜片与薄荷叶的粗麻香囊，煮水喝下能驱散一整夜的寒潮湿气。' }),
    Object.freeze({ id: 'watch_painted_conch', chapterIndex: 0, pageInChapter: 1, title: '放进盲盒的彩绘螺', text: '石头在寒潮夜取走了小满木窗盲盒里的核桃黑麦包，第二天悄悄把画着日出波浪纹的浅滩白螺放进了木盒。' }),
    Object.freeze({ id: 'watch_morning_bell', chapterIndex: 0, pageInChapter: 2, title: '五点整的潮汐铜钟', text: '清晨五点守夜人敲响栈桥铜钟时，麦香面包房的烟囱正好升起第一缕白烟，那是海湾昼夜交接的暗号。' }),
  ]),
  essay_lute_and_rain: Object.freeze([
    Object.freeze({ id: 'rain_eaves_tempo', chapterIndex: 0, pageInChapter: 0, title: '屋檐水滴的节拍', text: '花语小筑玻璃温室的屋檐滴水声天然是每分钟七十二拍的行板，七弦常在雨夜坐在木阶上借雨声校准琴弦。' }),
    Object.freeze({ id: 'rain_starlight_hum', chapterIndex: 0, pageInChapter: 1, title: '替玫瑰弹的夜曲', text: '连绵阴雨让星光玫瑰迟迟不肯展叶，七弦隔着温室木门弹了一整晚G大调泛音，第二天清晨花苞便挂满金辉。' }),
    Object.freeze({ id: 'rain_kraft_waltz', chapterIndex: 0, pageInChapter: 2, title: '牛皮纸上的华尔兹', text: '七弦把沾着雨点的《微风烤炉华尔兹》炭笔手稿塞进面包房窗台盲盒，换走了小满烤的最后一只脆皮法棍。' }),
  ]),
});

export const ALL_FINDINGS = Object.freeze(
  BOOK_IDS.flatMap((bookId) => (BOOK_FINDINGS[bookId] || []).map((f) => Object.freeze({ ...f, bookId }))),
);

const FINDING_INDEX = new Map(ALL_FINDINGS.map((f, index) => [f.id, index]));

export function findingsForBook(bookId) {
  return BOOK_FINDINGS[bookId] || [];
}

export function findingByIndex(index) {
  return ALL_FINDINGS[count(index)] || null;
}

export function findingIndex(findingId) {
  return FINDING_INDEX.has(findingId) ? FINDING_INDEX.get(findingId) : -1;
}

export function isFindingFound(state, findingId) {
  const map = submap(state, 'mem', false);
  return !!map && map[findingId] === 1;
}

export function foundFindings(state) {
  const map = submap(state, 'mem', false);
  if (!map) return [];
  return ALL_FINDINGS.map((f, index) => ({ ...f, index })).filter((f) => map[f.id] === 1);
}

// ——— 跨书线索：两条发现都记下才连起来，手账只标已发现的联系 ———
export const CROSS_CLUES = Object.freeze([
  Object.freeze({
    id: 'cross_storm', title: '同一场海上风暴',
    a: Object.freeze({ bookId: 'novel_mist_beacon', findingId: 'mist_compass', line: '石头记住的是罗盘失灵、磁暴雾里靠人眼辨向。' }),
    b: Object.freeze({ bookId: 'novel_paper_crane', findingId: 'crane_storm', line: '诺诺伊记住的是雷云击穿纸鹤导电涂料，急件几乎送不出去。' }),
    note: '两本书说的是同一片外海：一个在雾里守灯，一个在云里送信，风暴在两人记忆里的样子并不一样。',
  }),
  Object.freeze({
    id: 'cross_wind', title: '风的方向',
    a: Object.freeze({ bookId: 'novel_paper_crane', findingId: 'crane_windsock', line: '石头替诺诺伊测出四季海风，起降坪才立得稳。' }),
    b: Object.freeze({ bookId: 'essay_window_seasons', findingId: 'window_spring', line: '窗边的风总是先碰到窗帘，再被写进随笔。' }),
    note: '同一种风，一头推着纸鹤起降，一头掀着窗边的布。',
  }),
  Object.freeze({
    id: 'cross_light', title: '给晚归的人留灯',
    a: Object.freeze({ bookId: 'novel_stone_oven', findingId: 'oven_blind_box', line: '面包房打烊后留两三只油纸面包和一盏小马灯。' }),
    b: Object.freeze({ bookId: 'essay_window_seasons', findingId: 'window_winter_lamp', line: '秋冬点起桌角的小灯，屋子就像刚出炉的面包一样暖。' }),
    note: '一盏灯留给路过的人，一盏灯留给屋里的人，写的是同一种「别急，还有光」。',
  }),
  Object.freeze({
    id: 'cross_silver_gull', title: '白鲸夜雾里的灯与琴',
    a: Object.freeze({ bookId: 'novel_mist_beacon', findingId: 'mist_seventh', line: '石头背着二十斤风暴灯爬上主桅，把光柱打进梳齿滩北侧死角。' }),
    b: Object.freeze({ bookId: 'novel_lakeside_nocturne', findingId: 'nocturne_silver_gull', line: '七弦在迷航的银鸥号甲板上弹琴安抚孩童，抬头望见了那束刺破浓雾的金光。' }),
    note: '原来那晚石头救下的客轮上，正站着初来海湾的七弦与年幼的阿絮；桅杆上的灯与甲板上的琴，隔着夜雾完成了第一次合奏。',
  }),
  Object.freeze({
    id: 'cross_breezy_meadow', title: '旧棉裙与第七根银弦',
    a: Object.freeze({ bookId: 'novel_swan_thread', findingId: 'swan_half_millimeter', line: '科琳娜穿着母亲留了半毫米余量的旧棉裙，清唱起《母亲的微风绿野》。' }),
    b: Object.freeze({ bookId: 'novel_lakeside_nocturne', findingId: 'nocturne_seventh_string', line: '七弦在千愿巨树下用崩断的第七根银弦，为牧羊人母亲写下了这首摇篮曲。' }),
    note: '阿絮在天鹅亭后台用金粉线修补的，不只是科琳娜母亲的旧衣，也是七弦十年前留在微风绿野的一段旧梦。',
  }),
  Object.freeze({
    id: 'cross_blindbox_conch', title: '木窗盲盒的无名回礼',
    a: Object.freeze({ bookId: 'novel_stone_oven', findingId: 'oven_blind_box', line: '小满在木窗盲盒里收到过彩绘海螺与牛皮纸五线谱，却不知是谁留下的。' }),
    b: Object.freeze({ bookId: 'essay_night_watch_tea', findingId: 'watch_painted_conch', line: '石头在寒潮夜取走核桃黑麦包后，把画了一整晚日出波浪纹的白螺放进了木盒。' }),
    note: '凌晨四点半的面包香暖了巡夜人的手，而巡夜人把海湾最早的日出画在海螺上还给了烤炉。',
  }),
  Object.freeze({
    id: 'cross_blindbox_waltz', title: '揉面节拍与春雨手稿',
    a: Object.freeze({ bookId: 'novel_stone_oven', findingId: 'oven_old_dough', line: '小满每天凌晨借着木窗盲盒里收到的那首三分拍华尔兹唤醒老面种。' }),
    b: Object.freeze({ bookId: 'essay_lute_and_rain', findingId: 'rain_kraft_waltz', line: '七弦在春雨夜听着温室滴水写下《微风烤炉华尔兹》，塞进面包房窗台换走了法棍。' }),
    note: '一张带着雨点印记的牛皮纸曲谱，把花语小筑屋檐的雨声变成了麦香面包房石窑前的圆舞曲。',
  }),
  Object.freeze({
    id: 'cross_storm_lacquer', title: '三十六只纸鹤的防雷衣',
    a: Object.freeze({ bookId: 'novel_paper_crane', findingId: 'crane_storm', line: '双子飓风夜普通导电纸鹤无法升空，全靠阿絮送来的防雷蜂蜡漆救了急件。' }),
    b: Object.freeze({ bookId: 'novel_dye_rainbow_canyon', findingId: 'canyon_beeswax_lacquer', line: '阿絮与诺诺伊在奇想染坊古染池用苏木红芯与野蜂蜡熬出了入水不濡的涂布漆。' }),
    note: '三天前在峡谷染坊里一次看似偶然的古法试色，恰好成了三天后雷暴夜穿越海峡的生命线。',
  }),
  Object.freeze({
    id: 'cross_three_forks', title: '退役灯船与八音盒契约',
    a: Object.freeze({ bookId: 'novel_nikki_night_tales', findingId: 'nikki_tuning_fork', line: '暖暖与大喵集齐石头、阿絮、小满与青禾守护的音叉，开启了礁石滩八音盒。' }),
    b: Object.freeze({ bookId: 'novel_seabreeze_blueprint', findingId: 'blueprint_three_forks', line: '十年前第七号灯标船退役拆解时，老船长将船首八音盒与三枚黄铜音叉托付给三家匠人。' }),
    note: '《奇想夜话》里像童话寻宝一样的月牙湾八音盒，在《空白蓝图》的建镇工程志里找到了沉甸甸的来处。',
  }),
]);

export function foundCrosses(state) {
  const map = submap(state, 'cross', false);
  if (!map) return [];
  return CROSS_CLUES.filter((c) => map[c.id] === 1);
}

export function refreshCrosses(state) {
  const map = submap(state, 'cross', true);
  if (!map) return [];
  const fresh = [];
  for (const clue of CROSS_CLUES) {
    if (map[clue.id] === 1) continue;
    if (isFindingFound(state, clue.a.findingId) && isFindingFound(state, clue.b.findingId)) {
      map[clue.id] = 1;
      fresh.push(clue);
    }
  }
  return fresh;
}

// ——— 章节话题：读完整章解锁一句可以拿去问居民的话 ———
export const CHAPTER_TALKS = Object.freeze([
  Object.freeze({ id: 'talk_mist_beacon', bookId: 'novel_mist_beacon', chapterIndex: 2, npc: 'shi', npcName: '石头', topic: '第七盏灯那晚', ask: '您背着那盏灯往上爬的时候，手心真的被麻绳勒出血了吗？', reply: '勒破了。可灯亮起来以后，海面上有一小块地方是暖的，那就够了。' }),
  Object.freeze({ id: 'talk_swan_thread', bookId: 'novel_swan_thread', chapterIndex: 1, npc: 'xu', npcName: '阿絮', topic: '那件旧棉裙', ask: '科琳娜后来把那件浅青棉裙带走了吗？', reply: '带走了。她说母亲留的半毫米，比任何一款礼服都合身。' }),
  Object.freeze({ id: 'talk_stone_oven', bookId: 'novel_stone_oven', chapterIndex: 1, npc: 'man', npcName: '小满', topic: '冻雨夜的披肩', ask: '把面种裹进披肩那晚，您自己冷不冷？', reply: '冷呀。可它活下来了，第二天四点照样醒了，我就跟着醒了。' }),
  Object.freeze({ id: 'talk_paper_crane', bookId: 'novel_paper_crane', chapterIndex: 1, npc: 'nonoy', npcName: '诺诺伊', topic: '起降坪的风', ask: '石头的测风记录现在还留着吗？', reply: '留着，夹在《海湾心愿日志》里。每次换风向标，我都会翻开看一眼。' }),
  Object.freeze({ id: 'talk_greenhouse', bookId: 'novel_greenhouse_seasons', chapterIndex: 0, npc: 'he', npcName: '青禾', topic: '包软布的剪刀', ask: '真的连剪刀都要包软布？', reply: '剪口一钝，枝条就会觉得自己被扯了一下。它们不喊，可我知道。' }),
  Object.freeze({ id: 'talk_nikki', bookId: 'novel_nikki_night_tales', chapterIndex: 1, npc: 'qi', npcName: '七弦', topic: '三枚音叉的诗', ask: '那三行诗是您写的吗？', reply: '是我写的。只是我没想到，最后是石头、阿絮和小满替我写完了后三行。' }),
  Object.freeze({ id: 'talk_window', bookId: 'essay_window_seasons', chapterIndex: 0, npc: 'he', npcName: '青禾', topic: '窗台上的白瓷杯', ask: '窗台那只白瓷水杯，真能接住清晨的微光？', reply: '接不住光，可它接住了一早上的凉水汽。我倒觉得这才像过日子。' }),
  Object.freeze({ id: 'talk_blank', bookId: 'essay_cabin_blank', chapterIndex: 0, npc: 'xu', npcName: '阿絮', topic: '留白和空荡', ask: '留白和空荡，要怎么分辨呢？', reply: '空荡是你不知道要放什么；留白是你知道，只是先留着。' }),
  Object.freeze({ id: 'talk_momo', bookId: 'essay_momo_snacks', chapterIndex: 0, npc: 'man', npcName: '小满', topic: '大喵的二十分钟', ask: '大喵真的在沙发上坐满过二十分钟吗？', reply: '坐满过一次。那天曲奇刚出炉，它连尾巴都没摇。' }),
  Object.freeze({ id: 'talk_lakeside_nocturne', bookId: 'novel_lakeside_nocturne', chapterIndex: 2, npc: 'qi', npcName: '七弦', topic: '第七根银弦与旧歌', ask: '《母亲的微风绿野》真是您用断掉的第七根银弦写出来的吗？', reply: '那根纯银弦崩断时的尾音很轻，像牧羊坡上的夜风。后来阿絮替科琳娜补好那件旧棉裙时，我就知道这首歌终于回家了。' }),
  Object.freeze({ id: 'talk_scrapbook_secret', bookId: 'novel_scrapbook_secret', chapterIndex: 3, npc: 'nuo', npcName: '小桃', topic: '第十二串五花肉', ask: '原来大喵弄丢的第十二串烤五花肉，是您悄悄找小满补上的？', reply: '嘘——千万别让大喵听见！它那天是为了帮我追被海风吹跑的糖纸才撞翻烤签的，本集市情报员当然要护住大侦探的面子啦！' }),
  Object.freeze({ id: 'talk_seabreeze_blueprint', bookId: 'novel_seabreeze_blueprint', chapterIndex: 3, npc: 'shi', npcName: '石头', topic: '退役灯船的肋木', ask: '西岸渡口和海风工坊岛的老栈桥，真是用第七号灯标船拆下的船肋搭的？', reply: '嗯，十八根老橡木船肋，一根没少。每次踩在栈桥上听见木板响，我都觉得那条老船还在替咱们守着海湾。' }),
  Object.freeze({ id: 'talk_dye_canyon', bookId: 'novel_dye_rainbow_canyon', chapterIndex: 3, npc: 'xu', npcName: '阿絮', topic: '防雷蜂蜡苏木漆', ask: '您在奇想染坊熬出防雷蜂蜡漆时，想到过它会护送三十六只纸鹤穿过飓风吗？', reply: '那时候只想着别让诺诺伊的风筝被雨水淋花。可手艺就是这样，你认真对待每一寸布和纸，它总会在某一天替你接住风雨。' }),
  Object.freeze({ id: 'talk_night_watch_tea', bookId: 'essay_night_watch_tea', chapterIndex: 0, npc: 'shi', npcName: '石头', topic: '盲盒里的彩绘海螺', ask: '小满木窗盲盒里那枚画着日出波浪纹的白海螺，果然是您巡夜时放进去的吧？', reply: '咳……她烤的核桃黑麦包救了我好几个寒潮夜。我嘴笨不会写感谢信，只能把守夜亭看到的日出画在海螺上还给她。' }),
  Object.freeze({ id: 'talk_lute_and_rain', bookId: 'essay_lute_and_rain', chapterIndex: 0, npc: 'qi', npcName: '七弦', topic: '牛皮纸上的华尔兹', ask: '您塞进面包房盲盒的那张《微风烤炉华尔兹》，现在成了小满揉面的节拍呢。', reply: '我路过樱花巷时常听见她哼那段三分拍。用一首雨夜写的小曲换一只热法棍，大概是我这辈子最划算的一笔稿费。' }),
]);

export function talksForBook(bookId) {
  return CHAPTER_TALKS.filter((t) => t.bookId === bookId);
}

export function unlockTalk(state, talkId) {
  const talk = CHAPTER_TALKS.find((t) => t.id === talkId);
  if (!talk) return null;
  const map = submap(state, 'talk', true);
  if (!map || map[talk.id] === 1) return null;
  map[talk.id] = 1;
  return talk;
}

export function foundTalks(state) {
  const map = submap(state, 'talk', false);
  if (!map) return [];
  return CHAPTER_TALKS.filter((t) => map[t.id] === 1);
}

export function talkedTalks(state) {
  const map = submap(state, 'talked', false);
  if (!map) return [];
  return CHAPTER_TALKS.filter((t) => map[t.id] === 1);
}

export function markTalked(state, talkId) {
  const talk = CHAPTER_TALKS.find((t) => t.id === talkId);
  if (!talk) return null;
  const map = submap(state, 'talked', true);
  if (!map) return null;
  map[talk.id] = 1;
  return talk;
}

// ——— 陈列位：书架上的 3 个收藏位，放已读过的书封或小签 ———
export const SHOWCASE_LABELS = Object.freeze(['最左一格', '中间一格', '最右一格']);

export function showcase(state) {
  const map = submap(state, 'show', false) || {};
  return [0, 1, 2].map((slot) => {
    const raw = count(map['s' + slot]);
    return raw > 0 ? Math.min(BOOK_IDS.length, raw) - 1 : null;
  });
}

export function setShowcase(state, slot, bookIndex) {
  const map = submap(state, 'show', true);
  const list = showcase(state);
  if (!map) return { ok: false, list, message: '' };
  if (!(slot >= 0 && slot < READER_LIMITS.showcaseSlots)) return { ok: false, list, message: '没有这一格' };
  if (bookIndex === null || bookIndex < 0) {
    delete map['s' + slot];
    return { ok: true, list: showcase(state), message: '这一格空出来了' };
  }
  if (!(bookIndex < BOOK_IDS.length)) return { ok: false, list, message: '书架里没有这本书' };
  map['s' + slot] = bookIndex + 1;
  return { ok: true, list: showcase(state), message: '放好了，翻开就能回到这本' };
}

export function showcaseCount(state) {
  return showcase(state).filter((v) => v !== null).length;
}

// ——— 地点开场：不同书架、书桌、诺诺伊家给一句不同的环境细节 ———
export const PLACE_INTROS = Object.freeze({
  bookshelf: Object.freeze({ title: '从书架取一本书', place: '自家书架', detail: '第二层的木板被海风吹得微微发潮，指尖蹭过书脊会留下一点松木味。', note: '书脊颜色是按你放回去的顺序排的。' }),
  desk: Object.freeze({ title: '在书桌读一会儿', place: '书桌', detail: '桌角压着一张没写完的便签，灯罩把光圈收得很小，只够照亮一页。', note: '读到一半抬头，窗外的天色已经变了。' }),
  nonoy: Object.freeze({ title: '诺诺伊家的书架', place: '诺诺伊家', detail: '书架最下层塞着《海湾心愿日志》，书页间夹着几片干掉的银箔纸鹤翅膀。', note: '诺诺伊在扉页写过一句：借走可以，记得把风的方向还回来。' }),
  theater: Object.freeze({ title: '剧场旁的临时书架', place: '剧情剧场', detail: '临时书架是几只木箱叠起来的，书却被摆得很齐。', note: '散场以后，这里比台上安静。' }),
  resident: Object.freeze({ title: '按居民的提示翻到这里', place: '书架', detail: '刚才聊天时提到的那段，正好夹着一枚旧书签。', note: '读过的段落，回头再找会快一点。' }),
});

export function placeIntro(source) {
  return PLACE_INTROS[source] || PLACE_INTROS.bookshelf;
}

// ——— 访客研究：居民提出具体疑问，玩家从已读书里推荐一册 ———
export const RESEARCH_QUESTIONS = Object.freeze([
  Object.freeze({
    id: 'research_mist', npc: 'shi', npcName: '石头', bookId: 'novel_mist_beacon', bookName: '雾海航标与第七盏鲸油灯',
    question: '莱拉说我口述的时候漏了一段——灯标船平时到底挂几盏灯？我在书里怎么写的？',
    wrongReply: '不是这本。没关系，坐下来说两句也好，海风今天不大。',
    rightReply: '对，两白一红三盏。你翻到的那页，正好是我最不想再提的那一年。',
  }),
  Object.freeze({
    id: 'research_swan', npc: 'xu', npcName: '阿絮', bookId: 'novel_swan_thread', bookName: '天鹅亭的最后一根金粉线',
    question: '有人问我那半轴金粉线为什么一直没卖。我是为什么要留着的？',
    wrongReply: '唔，那本里没有这段。要不换一本？我等着。',
    rightReply: '嗯——留着，是等一个真正懂得衣裳灵魂的人。你记得比我自己还清楚。',
  }),
  Object.freeze({
    id: 'research_window', npc: 'he', npcName: '青禾', bookId: 'essay_window_seasons', bookName: '一扇窗的四季',
    question: '窗边那篇随笔开头，我说春天的风先碰到什么？我一时想不起来了。',
    wrongReply: '不是这一册。不过你能来问我，我挺高兴的。',
    rightReply: '窗帘。风先碰到窗帘，再把花香送进屋里。你读得很细。',
  }),
]);

export function researchAnswers(state) {
  return submap(state, 'research', false) || {};
}

export function researchState(state) {
  const answers = researchAnswers(state);
  const pending = RESEARCH_QUESTIONS.filter((q) => !answers[q.id]);
  const right = RESEARCH_QUESTIONS.filter((q) => answers[q.id] === 1).length;
  return { answers, pending, right, total: RESEARCH_QUESTIONS.length };
}

export function answerResearch(state, questionId, bookId) {
  const question = RESEARCH_QUESTIONS.find((q) => q.id === questionId);
  if (!question) return { ok: false, correct: false, reply: '', first: false };
  const map = submap(state, 'research', true);
  if (!map) return { ok: false, correct: false, reply: '', first: false };
  const first = !map[question.id];
  const correct = question.bookId === bookId;
  map[question.id] = correct ? 1 : 2;
  const reply = correct ? question.rightReply : question.wrongReply;
  return { ok: true, correct, reply, first, question: { ...question } };
}

// ——— 旧物闭环：读到旧物来历 → 向主人求证 → 摆到书架旁 → 收到一条批注 ———
export const RELIC_CHAINS = Object.freeze([
  Object.freeze({
    id: 'relic_compass', bookId: 'novel_mist_beacon', chapterIndex: 3, pageInChapter: 0,
    decoId: 'sideboard', decoName: '奶油餐边柜', npc: 'shi', npcName: '石头',
    title: '船长的黄铜怀表式罗盘', askText: '书里写船长把罗盘塞进您手心，它现在还在吗？',
    note: '石头说：罗盘现在就在你餐边柜上那只木盒里。指针有点歪，但它在的地方，就是岸。',
  }),
  Object.freeze({
    id: 'relic_musicbox', bookId: 'novel_nikki_night_tales', chapterIndex: 3, pageInChapter: 0,
    decoId: 'musicbox', decoName: '星光八音盒', npc: 'laila', npcName: '莱拉',
    title: '潮汐八音盒的温感蜡封', askText: '那层借火温才显影的蜡封，后来找到同样的第二只了吗？',
    note: '莱拉说：第二只没有。但你把它放在书架旁，火光一照，同一段五线谱就又响起来了。',
  }),
  Object.freeze({
    id: 'relic_window', bookId: 'essay_window_seasons', chapterIndex: 0, pageInChapter: 2,
    decoId: 'windowseat', decoName: '云朵飘窗', npc: 'he', npcName: '青禾',
    title: '窗台上的白瓷水杯', askText: '窗台那只白瓷杯，是刻意留着的吗？',
    note: '青禾说：杯子是旧的，光却是新的。你把它挪到飘窗上，这个家就有窗边了。',
  }),
]);

export function relicForPage(bookId, chapterIndex, pageInChapter) {
  return RELIC_CHAINS.find((r) => r.bookId === bookId && r.chapterIndex === chapterIndex && r.pageInChapter === pageInChapter) || null;
}

export function relicStage(state, relicId) {
  const map = submap(state, 'relic', false);
  if (!map) return 0;
  return Math.min(3, count(map[relicId]));
}

export function relicRead(state, relicId) {
  const chain = RELIC_CHAINS.find((r) => r.id === relicId);
  const map = submap(state, 'relic', true);
  if (!chain || !map) return 0;
  if (count(map[relicId]) < 1) map[relicId] = 1;
  return relicStage(state, relicId);
}

export function relicAsk(state, relicId) {
  const chain = RELIC_CHAINS.find((r) => r.id === relicId);
  if (!chain) return { ok: false, stage: 0, message: '' };
  const stage = relicStage(state, relicId);
  if (stage < 1) return { ok: false, stage, message: '先读到这件旧物出现的那一页，再去问。' };
  if (stage >= 2) return { ok: true, stage, message: chain.askText };
  const map = submap(state, 'relic', true);
  if (!map) return { ok: false, stage, message: '' };
  map[relicId] = 2;
  return { ok: true, stage: 2, message: `${chain.npcName}：${chain.askText}` };
}

export function relicSettle(state, relicId, placedDecoIds = []) {
  const chain = RELIC_CHAINS.find((r) => r.id === relicId);
  if (!chain) return { ok: false, stage: 0, note: '' };
  const stage = relicStage(state, relicId);
  if (stage < 2) return { ok: false, stage, note: '' };
  const placed = Array.isArray(placedDecoIds) ? placedDecoIds : [];
  if (!placed.includes(chain.decoId)) {
    return { ok: false, stage, note: `把「${chain.decoName}」摆在家里，这条批注才会落下来。` };
  }
  const map = submap(state, 'relic', true);
  if (!map) return { ok: false, stage, note: '' };
  map[relicId] = 3;
  return { ok: true, stage: 3, note: chain.note };
}

export function relicNotes(state) {
  return RELIC_CHAINS
    .map((chain) => ({ ...chain, stage: relicStage(state, chain.id) }))
    .filter((r) => r.stage >= 3);
}

// ——— 借阅小经历：借来 → 发现批注 → 归还（只对一本新故事，不动老书） ———
export const LOAN_STORY = Object.freeze({
  bookId: 'novel_paper_crane',
  steps: Object.freeze([
    Object.freeze({ key: 'borrow', title: '借来', text: '诺诺伊把《千愿巨树下的折纸信差》推过来：「这本借你。扉页别折角，用书签。」' }),
    Object.freeze({ key: 'note', title: '发现批注', text: '扉页右下角有一行铅笔小字：「1998 年秋，银箔纸鹤第一次飞过雷云。别学它。」笔迹比正文旧。' }),
    Object.freeze({ key: 'return', title: '归还', text: '把书放回诺诺伊家的书架时，那行铅笔字还在。她说：「看见了就好，不用还我。」' }),
  ]),
  doneLine: '借来的那本已经放回去了，扉页的铅笔字留在手账里。',
});

export function loanStage(state) {
  const map = submap(state, 'loan', false);
  if (!map) return 0;
  return Math.min(3, count(map.s));
}

export function loanPrompt(state) {
  const stage = loanStage(state);
  if (stage >= 3) return null;
  return LOAN_STORY.steps[stage];
}

export function advanceLoan(state) {
  const map = submap(state, 'loan', true);
  if (!map) return { stage: 0, step: null, done: false };
  const stage = Math.min(3, count(map.s) + 1);
  map.s = stage;
  return { stage, step: stage < 3 ? LOAN_STORY.steps[stage] : null, done: stage >= 3 };
}

// ——— 我的海湾读书记：从已记下的发现里选 3 条 ———
export function readingLog(state) {
  const map = submap(state, 'log', false) || {};
  return [0, 1, 2].map((slot) => {
    const raw = count(map['s' + slot]);
    return raw > 0 ? raw - 1 : null;
  });
}

export function setLogSlot(state, slot, index) {
  const list = readingLog(state);
  const reject = message => ({ ok: false, list, message });
  if (!Number.isInteger(slot) || slot < 0 || slot >= READER_LIMITS.logSlots) return reject('没有这一格');
  if (index === null) {
    const map = submap(state, 'log', false);
    if (!map || list[slot] === null) return reject('这一条已经空着了');
    delete map['s' + slot];
    return { ok: true, list: readingLog(state), message: '这一条先空着' };
  }
  const finding = Number.isInteger(index) && index >= 0 && findingByIndex(index);
  if (!finding) return reject('没有这条发现');
  if (!isFindingFound(state, finding.id)) return reject('还没读到这条，先翻到那一页');
  if (list.includes(index)) return reject('这条发现已记在第 ' + (list.indexOf(index) + 1) + ' 格');
  const map = submap(state, 'log', true);
  if (!map) return reject('读书记暂时不可用');
  map['s' + slot] = index + 1;
  return { ok: true, list: readingLog(state), message: '记进读书记了' };
}

export function logEntries(state) {
  return readingLog(state).map((index) => (index === null ? null : findingByIndex(index)));
}

export function logComplete(state) {
  const entries = logEntries(state);
  return entries.every(Boolean) && new Set(entries).size === READER_LIMITS.logSlots;
}

// ——— 阅读页的一步派生：读到这一页会解锁什么 ———
export function discoverPage(state, bookId, chapterIndex, pageInChapter) {
  const fresh = [];
  for (const finding of findingsForBook(bookId)) {
    if (finding.chapterIndex !== chapterIndex || finding.pageInChapter !== pageInChapter) continue;
    if (isFindingFound(state, finding.id)) continue;
    const map = submap(state, 'mem', true);
    if (!map) continue;
    map[finding.id] = 1;
    fresh.push({ ...finding, bookId, index: findingIndex(finding.id) });
  }
  const clues = refreshCrosses(state);
  return { findings: fresh, clues };
}

// ——— 顶部一览：给阅读器一行摘要，不写存档 ———
export function shelfDigest(state) {
  return {
    found: foundFindings(state).length,
    totalFindings: ALL_FINDINGS.length,
    showcases: showcaseCount(state),
    bookmarks: BOOK_IDS.reduce((n, _id, index) => n + manualBookmarks(state, index).length, 0),
    logs: readingLog(state).filter((v) => v !== null).length,
    researches: researchState(state).right,
    relics: relicNotes(state).length,
    loan: loanStage(state),
    talks: foundTalks(state).length,
  };
}
