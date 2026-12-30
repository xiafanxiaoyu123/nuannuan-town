// 居家生活切片 · 规则层
//
// 只做纯数据与纯函数：不读 DOM、不碰 S、不写存档、不含随机与挂钟。
// 十组由 js/live/home-interactions.js（家具动作 6 组）、js/live/companion-events.js
// （共同事件 3 组）、js/live/props.js + home-interactions（桌面料理 1 组）接线。
//
// 存档：S.live.homeLife（可选字段；save-format 对 live 的未知键原样保留，旧档没有它时全走默认值）。
// 一次性奖励与共同事件完成标记仍由 companion-events.js 的 live.companion 管，这里不重复记账。
export const HOME_LIFE_VERSION = 1;

const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '');
const int = (v, min, max) => (Number.isSafeInteger(v) && v >= min && v <= max ? v : null);

// ——— 十组 · 一百项清单（QA 与面板都按这张表核对）———
export const HOME_LIFE_GROUPS = Object.freeze([
  {
    id: 'seat', name: '坐下、起身与短暂停留',
    items: [
      { id: 'seat.pose', label: '按座高与扶手分姿态' },
      { id: 'seat.act', label: '坐下后可选喝茶/看书/观景' },
      { id: 'seat.invite', label: '邀请身边居民一起坐' },
      { id: 'seat.ambient', label: '短暂停留的环境声与节奏' },
      { id: 'seat.view', label: '可选坐姿视角' },
      { id: 'seat.momo', label: '大喵在脚边歇一会儿' },
      { id: 'seat.zone', label: '室内/庭院/海风岛不同微演出' },
      { id: 'seat.note', label: '首次静坐留一句手记' },
      { id: 'seat.exit', label: '起身的转身与收拾衔接' },
      { id: 'seat.host', label: '常用座位参与茶会' },
    ],
  },
  {
    id: 'bed', name: '上床休息与睡到明早',
    items: [
      { id: 'bed.clocks', label: '镇历与作物两个时钟的说明' },
      { id: 'bed.review', label: '睡前自选保留今天一件小事' },
      { id: 'bed.style', label: '不同床具的光照与姿势差异' },
      { id: 'bed.wake', label: '起床后的世界反馈' },
      { id: 'bed.span', label: '短躺与睡到明早分开' },
      { id: 'bed.momo', label: '大喵的睡前短回应' },
      { id: 'bed.dream', label: '随近期活动变化的梦前想法' },
      { id: 'bed.flow', label: '开灯—放书—上床的短流程' },
      { id: 'bed.todo', label: '起床只提示两项重点待办' },
      { id: 'bed.rest', label: '纯躺卧不推进时间的完整体验' },
    ],
  },
  {
    id: 'light', name: '灯光开关与居家氛围',
    items: [
      { id: 'light.dim', label: '亮度/暖冷两档' },
      { id: 'light.kind', label: '阅读灯与氛围灯的区分' },
      { id: 'light.scene', label: '保存一个房间的照明场景' },
      { id: 'light.night', label: '夜间自动启用某一方案' },
      { id: 'light.gesture', label: '靠近开灯的手势与瞬间' },
      { id: 'light.preview', label: '开灯前后小预览' },
      { id: 'light.range', label: '可关闭的照射范围预览' },
      { id: 'light.preset', label: '茶会与拍照两种预设' },
      { id: 'light.npc', label: '居民提到真实点亮的角落' },
      { id: 'light.cover', label: '灯光组合进装修方案封面' },
    ],
  },
  {
    id: 'vase', name: '花瓶换花与室内插花',
    items: [
      { id: 'vase.picker', label: '一次看全的可视选择器' },
      { id: 'vase.combo', label: '两枝搭配' },
      { id: 'vase.place', label: '两个安全的位置/高度档' },
      { id: 'vase.preset', label: '瓶器与花色的主题预设' },
      { id: 'vase.seed', label: '展示自己种过的花种' },
      { id: 'vase.lore', label: '选择器内接已有花材简介' },
      { id: 'vase.season', label: '当季花提示不锁其他选择' },
      { id: 'vase.gift', label: '一次带名字的插花纪念' },
      { id: 'vase.name', label: '命名一个桌面小景' },
      { id: 'vase.table', label: '把插花带进实际桌边演出' },
    ],
  },
  {
    id: 'frame', name: '画框、画架与风景主题',
    items: [
      { id: 'frame.cover', label: '本地成片成为画面内容' },
      { id: 'frame.pick', label: '缩略图一次选中主题' },
      { id: 'frame.paint', label: '轻量选色填一幅小景' },
      { id: 'frame.border', label: '几种边框与留白' },
      { id: 'frame.unlock', label: '完成见闻解锁专属风景卡' },
      { id: 'frame.title', label: '一行短标题表达来源' },
      { id: 'frame.wall', label: '画墙编排预设' },
      { id: 'frame.npc', label: '来访时提及具体图像' },
      { id: 'frame.lamp', label: '画灯或拍摄预览' },
      { id: 'frame.cover2', label: '装修方案封面保留所选主题' },
    ],
  },
  {
    id: 'ambience', name: '电视、音响与其他氛围小物',
    items: [
      { id: 'amb.tv', label: '真正的小镇播报频道' },
      { id: 'amb.music', label: '可选可停的短曲' },
      { id: 'amb.fire', label: '壁炉火光与靠近停留' },
      { id: 'amb.window', label: '可自由结束的窗边视角' },
      { id: 'amb.bird', label: '添水后真有一次来鸟' },
      { id: 'amb.tea', label: '茶几串起已有料理与端杯' },
      { id: 'amb.momo', label: '大喵真实走到窝边' },
      { id: 'amb.water', label: '水景与星愿石分清' },
      { id: 'amb.flow', label: '两三个微交互串成居家流程' },
      { id: 'amb.honest', label: '只展示真实演出清单' },
    ],
  },
  {
    id: 'meal', name: '桌面料理摆放、取回、品尝与赠送',
    items: [
      { id: 'meal.anchor', label: '桌面位置与朝向选择' },
      { id: 'meal.plate', label: '真盘子与人物动作承接' },
      { id: 'meal.quality', label: '质感与摆盘轮廓可见' },
      { id: 'meal.vessel', label: '两三种主题器皿' },
      { id: 'meal.gift', label: '居民记住送来的那一口' },
      { id: 'meal.set', label: '成套摆桌预设' },
      { id: 'meal.route', label: '来源、数量与返回点' },
      { id: 'meal.album', label: '菜单与成片一起回看' },
      { id: 'meal.talk', label: '品尝时可选话题' },
      { id: 'meal.move', label: '改动前展示会返回哪些成品' },
    ],
  },
  {
    id: 'tea', name: '共同事件：两杯慢慢凉的茶',
    items: [
      { id: 'tea.open', label: '按最近小事补不同开场' },
      { id: 'tea.pour', label: '端杯的小动作可选' },
      { id: 'tea.snack', label: '带一款已做好的点心' },
      { id: 'tea.act', label: '杯子与目光的连续动作' },
      { id: 'tea.topic', label: '休息/手艺/今日见闻三选一' },
      { id: 'tea.weather', label: '雨声或夜灯变化' },
      { id: 'tea.next', label: '次日回应记得具体事' },
      { id: 'tea.memory', label: '回忆保存所选话题' },
      { id: 'tea.corner', label: '茶会里萌生角落布置的想法' },
      { id: 'tea.linger', label: '结束后可以再坐一会儿' },
    ],
  },
  {
    id: 'corner', name: '共同事件：灯与座椅角落',
    items: [
      { id: 'corner.name', label: '引用真实灯与椅的名称' },
      { id: 'corner.sketch', label: '一张草图或预览开展交流' },
      { id: 'corner.theme', label: '阅读/看窗/喝茶三种主题' },
      { id: 'corner.observe', label: '按方向与环境给具体观察' },
      { id: 'corner.visit', label: '人物之后真的来坐一次' },
      { id: 'corner.compare', label: '初版与改进的前后对照' },
      { id: 'corner.night', label: '分享时用保存的夜间氛围' },
      { id: 'corner.title', label: '给角落一个短标题' },
      { id: 'corner.passage', label: '通行与舒适的可解释建议' },
      { id: 'corner.locate', label: '回忆里直达实际角落' },
    ],
  },
  {
    id: 'photo', name: '共同事件：真实合照与分享',
    items: [
      { id: 'photo.cover', label: '实际照片成为回忆封面' },
      { id: 'photo.pose', label: '两个符合性格的小动作' },
      { id: 'photo.prep', label: '拍摄前商量地点或道具' },
      { id: 'photo.detail', label: '记住地点与画面细节' },
      { id: 'photo.next', label: '次日她提起第一次的紧张' },
      { id: 'photo.season', label: '可选收集季节合影' },
      { id: 'photo.index', label: '从回忆定位相关图片' },
      { id: 'photo.stand', label: '邀请并肩站好的轻工具' },
      { id: 'photo.theme', label: '同色或手艺主题' },
      { id: 'photo.story', label: '短对话与成片连续展示' },
    ],
  },
]);

export const HOME_LIFE_ITEM_COUNT = HOME_LIFE_GROUPS.reduce((n, group) => n + group.items.length, 0);

// ——— 存档：可选字段，缺什么补什么 ———
export function defaultHomeLife() {
  return {
    v: HOME_LIFE_VERSION,
    seat: { lastId: '', zone: '', notes: {}, invited: {}, hosted: 0 },
    bed: { span: 'morning', reviews: [], dream: 0, lastWake: '', restCount: 0 },
    light: { dim: {}, scene: null, night: false, preset: '' },
    vase: { by: {}, named: [] },
    frame: { by: {}, wall: [] },
    ambience: { tv: '', music: '', fire: false, window: false, bird: '', flow: 0 },
    meal: { anchor: {}, preset: '', talk: {}, album: [], vessel: 'plain' },
    tea: { talk: '', snack: '', linger: false, next: '' },
    corner: { theme: '', title: '', night: false, visit: '', compare: null, sketch: false },
    photo: { pose: '', theme: '', prep: '', detail: '', next: '', seasons: [] },
  };
}
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export function normalizeHomeLife(raw) {
  const out = defaultHomeLife();
  if (!plain(raw)) return out;
  if (plain(raw.seat)) {
    out.seat.lastId = text(raw.seat.lastId, 40);
    out.seat.zone = text(raw.seat.zone, 12);
    out.seat.notes = plain(raw.seat.notes) ? Object.fromEntries(Object.entries(raw.seat.notes).filter(([k, v]) => text(k, 40) && text(v, 120)).slice(-40)) : {};
    out.seat.invited = plain(raw.seat.invited) ? Object.fromEntries(Object.entries(raw.seat.invited).filter(([k, v]) => text(k, 24) && text(v, 12)).slice(-12)) : {};
    out.seat.hosted = int(raw.seat.hosted, 0, 9999) ?? 0;
  }
  if (plain(raw.bed)) {
    out.bed.span = raw.bed.span === 'doze' ? 'doze' : 'morning';
    out.bed.reviews = Array.isArray(raw.bed.reviews) ? raw.bed.reviews.filter((r) => plain(r) && text(r.day, 12) && text(r.text, 60)).slice(-14) : [];
    out.bed.dream = int(raw.bed.dream, 0, 999) ?? 0;
    out.bed.lastWake = text(raw.bed.lastWake, 12);
    out.bed.restCount = int(raw.bed.restCount, 0, 9999) ?? 0;
  }
  if (plain(raw.light)) {
    out.light.dim = plain(raw.light.dim) ? Object.fromEntries(Object.entries(raw.light.dim).filter(([k, v]) => text(k, 40) && (v === 'warm' || v === 'cool')).slice(-60)) : {};
    out.light.scene = plain(raw.light.scene) && text(raw.light.scene.name, 20) ? { name: text(raw.light.scene.name, 20), ids: Array.isArray(raw.light.scene.ids) ? raw.light.scene.ids.filter((v) => text(v, 40)).slice(0, 24) : [] } : null;
    out.light.night = raw.light.night === true;
    out.light.preset = ['tea', 'photo', ''].includes(raw.light.preset) ? raw.light.preset : '';
  }
  if (plain(raw.vase)) {
    for (const [k, v] of Object.entries(plain(raw.vase.by) ? raw.vase.by : {}).slice(-40)) {
      if (!text(k, 40) || !plain(v)) continue;
      out.vase.by[k] = {
        flowers: vaseNormalize(v.flowers),
        place: v.place === 'high' ? 'high' : 'low',
        name: text(v.name, 16),
        preset: text(v.preset, 20),
      };
    }
    out.vase.named = Array.isArray(raw.vase.named) ? raw.vase.named.filter((v) => plain(v) && text(v.name, 16)).slice(-12) : [];
  }
  if (plain(raw.frame)) {
    for (const [k, v] of Object.entries(plain(raw.frame.by) ? raw.frame.by : {}).slice(-40)) {
      if (!text(k, 40) || !plain(v)) continue;
      out.frame.by[k] = {
        theme: text(v.theme, 24), border: ['none', 'wood', 'gold'].includes(v.border) ? v.border : 'none',
        title: text(v.title, 20), cover: int(v.cover, 1, 999999) ?? null, paint: text(v.paint, 24),
      };
    }
    out.frame.wall = Array.isArray(raw.frame.wall) ? raw.frame.wall.filter((v) => text(v, 40)).slice(-8) : [];
  }
  if (plain(raw.ambience)) {
    out.ambience.tv = text(raw.ambience.tv, 20);
    out.ambience.music = text(raw.ambience.music, 20);
    out.ambience.fire = raw.ambience.fire === true;
    out.ambience.window = raw.ambience.window === true;
    out.ambience.bird = text(raw.ambience.bird, 12);
    out.ambience.flow = int(raw.ambience.flow, 0, 999) ?? 0;
  }
  if (plain(raw.meal)) {
    out.meal.anchor = plain(raw.meal.anchor) ? Object.fromEntries(Object.entries(raw.meal.anchor).filter(([k, v]) => text(k, 48) && text(v, 24)).slice(-40)) : {};
    out.meal.preset = text(raw.meal.preset, 20);
    out.meal.vessel = ['plain', 'wood', 'blue'].includes(raw.meal.vessel) ? raw.meal.vessel : 'plain';
    out.meal.talk = plain(raw.meal.talk) ? Object.fromEntries(Object.entries(raw.meal.talk).filter(([k, v]) => text(k, 24) && text(v, 12)).slice(-20)) : {};
    out.meal.album = Array.isArray(raw.meal.album) ? raw.meal.album.filter((v) => plain(v) && text(v.menu, 200)).slice(-8) : [];
  }
  if (plain(raw.tea)) {
    out.tea.talk = ['rest', 'craft', 'today', ''].includes(raw.tea.talk) ? raw.tea.talk : '';
    out.tea.snack = text(raw.tea.snack, 48);
    out.tea.linger = raw.tea.linger === true;
    out.tea.next = text(raw.tea.next, 60);
  }
  if (plain(raw.corner)) {
    out.corner.theme = ['read', 'window', 'tea', ''].includes(raw.corner.theme) ? raw.corner.theme : '';
    out.corner.title = text(raw.corner.title, 16);
    out.corner.night = raw.corner.night === true;
    out.corner.visit = text(raw.corner.visit, 12);
    out.corner.sketch = raw.corner.sketch === true;
    out.corner.compare = plain(raw.corner.compare) ? { before: Array.isArray(raw.corner.compare.before) ? raw.corner.compare.before.filter((v) => text(v, 40)).slice(0, 8) : [], after: Array.isArray(raw.corner.compare.after) ? raw.corner.compare.after.filter((v) => text(v, 40)).slice(0, 8) : [] } : null;
  }
  if (plain(raw.photo)) {
    out.photo.pose = ['stand', 'wave', 'lookback', ''].includes(raw.photo.pose) ? raw.photo.pose : '';
    out.photo.theme = ['color', 'craft', ''].includes(raw.photo.theme) ? raw.photo.theme : '';
    out.photo.prep = text(raw.photo.prep, 20);
    out.photo.detail = text(raw.photo.detail, 60);
    out.photo.next = text(raw.photo.next, 60);
    out.photo.seasons = Array.isArray(raw.photo.seasons) ? [...new Set(raw.photo.seasons.filter((v) => ['spring', 'summer', 'autumn', 'winter'].includes(v)))].slice(0, 4) : [];
  }
  return out;
}
export const lifeOf = (state) => (plain(state?.live?.homeLife) ? state.live.homeLife : defaultHomeLife());

// ——— 1. 坐下、起身与短暂停留 ———
const SEAT_STYLE = {
  chair: { top: 0.56, lean: -0.035, legs: 'down', arms: 'rest', label: '端坐' },
  sofa: { top: 0.6, lean: -0.09, legs: 'cross', arms: 'open', label: '靠进沙发' },
  n_bean: { top: 0.59, lean: -0.16, legs: 'cross', arms: 'hug', label: '陷进豆袋' },
  ottoman: { top: 0.53, lean: -0.02, legs: 'down', arms: 'rest', label: '坐直' },
  hammock: { top: 0.68, lean: -0.2, legs: 'stretch', arms: 'behind', label: '躺进吊床' },
  bench: { top: 0.56, lean: -0.05, legs: 'down', arms: 'rest', label: '并肩坐' },
  swing: { top: 0.65, lean: -0.07, legs: 'swing', arms: 'hold', label: '轻轻晃' },
};
export const seatStyle = (id) => SEAT_STYLE[id] || SEAT_STYLE.chair;
export const seatActions = () => [
  { id: 'tea', label: '喝杯茶', line: '杯子捧在手心，热气把脸熏得暖暖的。' },
  { id: 'read', label: '看会儿书', line: '翻到夹着书签的那一页，字句比平时慢。' },
  { id: 'view', label: '看看外面', line: '窗外的风把树梢吹得很低，什么也不用做。' },
];
export const seatZoneShow = (zone) => ({
  house: { ambient: 'wind', line: '屋里的木头味道和窗外的风声一起进来。' },
  home: { ambient: 'bird', line: '院子里的虫鸣一声一声，太阳正好落在膝头。' },
  build: { ambient: 'wave', line: '海风从岛边吹上来，把衣角吹得鼓鼓的。' },
}[zone] || { ambient: 'wind', line: '坐了一会儿，肩膀松下来了。' });
export function seatNote(first, zone) {
  if (!first) return '';
  return `第一次在${zone === 'build' ? '海风岛' : zone === 'home' ? '庭院' : '屋里'}坐下来，什么也没做，却觉得这一天有了一个停顿。`;
}
export const seatInviteLine = (npcName, seatName) => `${npcName}在你旁边的${seatName}坐下，两个人一时都没说话。`;
export const seatMomoLine = () => '大喵在脚边绕了两圈，找一个不挡路的位置趴下来。';
export const seatExitFlow = () => ({ turn: '朝椅背外转半圈再起身', tidy: '顺手把靠垫拍平' });
export const seatHostNote = (count) => (count > 0 ? `这张座位已经陪过 ${count} 次茶会。` : '点一盏灯，把常坐的位置留给下一次茶会。');

// ——— 2. 上床休息与睡到明早 ———
export const bedClocks = (gameDayText, cropHint) => [
  { id: 'town', label: '小镇日历', detail: gameDayText ? `会前进到 ${gameDayText}` : '会前进一天' },
  { id: 'crop', label: '作物与现实', detail: cropHint || '作物按现实时间长大，不会因此加速' },
];
export const bedSpans = () => [
  { id: 'doze', label: '短躺一会儿', detail: '躺着但不推进时间，随时起身' },
  { id: 'morning', label: '睡到明早', detail: '小镇日历前进一天，作物不受影响' },
];
export const bedReviewPrompts = () => ['今天做过的一件小事', '今天遇见的一个瞬间', '今天最想留下的一句话'];
export const bedDreamSeed = (recent) => (recent ? `梦里又回到${recent}。` : '梦里有一条没有尽头的小路，走着走着就天亮了。');
export const bedStyleLine = (bedName) => `${bedName || '这张床'}的被子有点重，翻身的时候会陷下去一点。`;
export function bedWakeLines({ weather, npcName, honored }) {
  return [
    weather ? `窗外的天色是${weather}。` : '窗外已经亮了。',
    npcName ? `${npcName}已经在外面走动了。` : '',
    honored ? '昨天留下的那件小事还记着。' : '',
  ].filter(Boolean);
}
export const bedMomoLine = () => '大喵跳上床尾，踩了两下被子才躺好。';
export const bedFlow = (lampOn) => [
  { done: !!lampOn, label: lampOn ? '灯已经开着' : '先把灯打开' },
  { done: false, label: '把书放在床头' },
  { done: false, label: '躺下' },
];
export function bedTodo(items) {
  const list = (items || []).filter(Boolean);
  return list.slice(0, 2);
}
export const bedRestNote = () => '只是躺着，没有睡过去。房间里的声音一点点变清楚。';

// ——— 3. 灯光开关与居家氛围 ———
export const LAMP_KIND = {
  floorlamp: { kind: 'reading', label: '阅读灯', warm: '暖白', cool: '冷白' },
  n_lamp: { kind: 'mood', label: '氛围灯', warm: '暖黄', cool: '月白' },
  lamp: { kind: 'mood', label: '小夜灯', warm: '橘黄', cool: '浅蓝' },
  post: { kind: 'reading', label: '门廊灯', warm: '暖白', cool: '冷白' },
};
export const lampKind = (id) => LAMP_KIND[id] || { kind: 'mood', label: '灯具', warm: '暖', cool: '冷' };
export const lampDims = () => [{ id: 'warm', label: '暖光 · 低' }, { id: 'cool', label: '冷光 · 高' }];
export function lightScenePayload(lights) {
  const list = (lights || []).filter((l) => l && l.id);
  return { name: list.length ? `${list.length} 盏灯` : '当前照明', ids: list.map((l) => l.id), states: list.map((l) => ({ id: l.id, on: l.on !== false, dim: l.dim === 'cool' ? 'cool' : 'warm' })) };
}
export function nightAutoPlan(scene, night) {
  if (!scene || !scene.ids?.length) return '';
  return night ? `入夜后自动点亮「${scene.name}」` : `白天保持「${scene.name}」里的灯关着`;
}
export const lampGesture = (on) => (on ? '抬手在灯罩下轻轻一拨' : '伸手把灯绳按下去');
export const lightPreview = (on, dim) => (on ? `开灯后：${dim === 'cool' ? '冷白光铺满地面' : '暖光落在椅子一侧'}` : '关灯后：只留窗外一点亮');
export const lightRangeNote = (id) => (lampKind(id).kind === 'reading' ? '范围集中在灯下一米，适合看书' : '范围铺散到半个房间，适合久坐');
export const lightPresets = () => [
  { id: 'tea', label: '茶会', line: '两盏暖光分开照亮桌边，脸不会背光' },
  { id: 'photo', label: '拍照', line: '主光从左前方来，影子落在身后' },
];
export const lightNpcLine = (name) => `“${name}这一角是真的亮了，不是摆着好看。”`;
export const lightCoverNote = (scene) => (scene ? `装修方案封面记着「${scene.name}」` : '还没存过照明方案');

// ——— 4. 花瓶换花与室内插花 ———
export const VASE_FLOWERS = Object.freeze([
  { id: 'rose', name: '星光玫瑰', note: '花瓣厚，插高一点更好看' },
  { id: 'sunflower', name: '向日葵', note: '茎硬，适合单枝立着' },
  { id: 'tulip', name: '郁金香', note: '半开的时候最挺' },
  { id: 'lavender', name: '薰衣草', note: '细碎，两枝一起才不空' },
  { id: 'moonflower', name: '月见花', note: '入夜才香' },
  { id: 'strawberry', name: '甜心红果枝', note: '果子会慢慢垂下来' },
]);
export const vaseFlower = (id) => VASE_FLOWERS.find((f) => f.id === id) || null;
export function vaseComboLimits() { return { max: 2, places: ['low', 'high'] }; }
export function vaseNormalize(flowers) {
  return [...new Set((Array.isArray(flowers) ? flowers : []).filter((id) => vaseFlower(id)))].slice(0, 2);
}
export function vasePresets() {
  return [
    { id: 'morning', label: '清晨', flowers: ['sunflower', 'tulip'] },
    { id: 'night', label: '夜里', flowers: ['moonflower', 'lavender'] },
    { id: 'sweet', label: '甜口', flowers: ['rose', 'strawberry'] },
  ];
}
export const vaseSeasonHint = (season) => ({
  spring: '当季是玫瑰与郁金香，想用别的花也随时可以。',
  summer: '当季是向日葵与甜心红果枝，想用别的花也随时可以。',
  autumn: '当季是薰衣草与玫瑰，想用别的花也随时可以。',
  winter: '当季是月见花，想用别的花也随时可以。',
}[season] || '当季花只是提示，不会锁住其他选择。');
export function vaseCommemoration(flowerName, npcName) {
  return `${npcName ? npcName + '送的' : ''}${flowerName}插了两枝，摆在桌边正好挡不住对面的人。`;
}
export function vaseTableLine(flowers) {
  const names = (flowers || []).map((id) => vaseFlower(id)?.name).filter(Boolean);
  return names.length ? `桌边的瓶里是${names.join('与')}，说笑的时候会跟着晃。` : '桌上还空着一只瓶子。';
}

// ——— 5. 画框、画架与风景主题 ———
export const FRAME_BORDERS = Object.freeze([
  { id: 'none', label: '无边框', pad: 0 },
  { id: 'wood', label: '木框', pad: 0.06 },
  { id: 'gold', label: '金边', pad: 0.09 },
]);
export const frameBorder = (id) => FRAME_BORDERS.find((b) => b.id === id) || FRAME_BORDERS[0];
export const frameThumbs = (themes) => (themes || []).map((t) => ({ id: t.id, name: t.name, thumb: t.thumb || '' }));
export function frameCoverShot(shot) {
  if (!Number.isSafeInteger(shot) || shot < 1) return null;
  return { kind: 'local-photo', shot, label: `第 ${shot} 张照片` };
}
export const framePaintSteps = () => [
  { id: 'sky', label: '铺一层天色' },
  { id: 'land', label: '压一道地平线' },
  { id: 'accent', label: '点一处亮色' },
];
export const frameUnlockNote = (finding) => (finding ? `读到「${finding}」之后，这张风景卡就留下来了。` : '完成对应见闻会解锁专属风景卡。');
export const frameTitleHint = () => '给这张画留一行短标题，比如「海边那天的风」。';
export const frameWallPresets = () => [
  { id: 'line', label: '一字排开', slots: 3 },
  { id: 'pair', label: '两幅对挂', slots: 2 },
  { id: 'cluster', label: '三幅成组', slots: 3 },
];
export const frameNpcLine = (title) => (title ? `“画里这个地方我去过，就是${title}吧？”` : '“这幅画的颜色看着就暖和。”');
export const frameLampNote = (on) => (on ? '画灯已经从斜上方打过来' : '把画灯打开，画面会清楚很多');
export const frameCoverTheme = (theme) => (theme ? `方案封面记着「${theme}」` : '还没选过风景');

// ——— 6. 电视、音响与其他氛围小物 ———
export const TV_CHANNELS = Object.freeze([
  { id: 'town', label: '小镇播报', lines: ['今天花愿镇的风从东南来，晒被子的好天气。', '傍晚六点，糖果屋前的灯会先亮起来。'] },
  { id: 'sea', label: '海岸天气', lines: ['浪高不到半米，适合坐船出去转一圈。'] },
  { id: 'cook', label: '料理时间', lines: ['今天教一道番茄炖菜，火要小，时间要够。'] },
]);
export const tvChannel = (id) => TV_CHANNELS.find((c) => c.id === id) || TV_CHANNELS[0];
export const MUSIC_TRACKS = Object.freeze([
  { id: 'dusk', label: '黄昏的走廊', seconds: 42 },
  { id: 'rain', label: '雨落在瓦上', seconds: 36 },
  { id: 'star', label: '星光小曲', seconds: 48 },
]);
export const musicTrack = (id) => MUSIC_TRACKS.find((t) => t.id === id) || MUSIC_TRACKS[0];
export const fireGlow = (near) => (near ? '火光在手上跳，靠得近才听得见柴火裂开的声音' : '壁炉里的火苗把地板照出一小块暖色');
export const windowViewLine = (cloud) => (cloud === 'high' ? '云走得很高，一片接一片地过去' : '云压得低，天边那一线亮着');
export const birdVisitPlan = (watered) => (watered ? { birds: 1, line: '第二杯茶还没喝完，一只小鸟落在浴盆边上' } : { birds: 0, line: '先添一点清水，才会有客人来' });
export const teaFlowSteps = (hasPot) => [
  { done: !!hasPot, label: hasPot ? '壶已经在桌上' : '从茶几上拿起壶' },
  { done: false, label: '倒一杯，等它凉一点' },
  { done: false, label: '坐下喝第一口' },
];
export const momoBedPlan = (catNear) => (catNear ? { walk: true, line: '大喵从门边走过来，在窝口转半圈才趴下' } : { walk: false, line: '大喵不在附近，窝里留着上一只猫的温度' });
export const WATER_NOTES = Object.freeze({
  fountain: '喷泉只是看着舒服，不会给奖励。',
  goldfountain: '金色喷泉是把心愿放进水里，和星愿石的奖励不是一回事。',
  wishing: '许愿在星愿石那边结算，这里只负责好看。',
});
export const HOME_FLOW = Object.freeze([
  { id: 'lamp', label: '开灯' },
  { id: 'tv', label: '放一段播报' },
  { id: 'tea', label: '倒一杯茶' },
  { id: 'seat', label: '坐下' },
]);
export function flowStep(done) { return HOME_FLOW[Math.min(done, HOME_FLOW.length - 1)]; }
export const ambienceInventory = () => [
  { id: 'tv', ok: true, label: '电视：两行真实播报' },
  { id: 'music', ok: true, label: '音响：一首可停的短曲' },
  { id: 'fire', ok: true, label: '壁炉：靠近才有的火光与声' },
  { id: 'window', ok: true, label: '飘窗：可以随时结束的窗边视角' },
  { id: 'bird', ok: true, label: '鸟浴盆：添水后会来一次小鸟' },
];

// ——— 7. 桌面料理 ———
export const MEAL_VESSELS = Object.freeze([
  { id: 'plain', label: '素白盘' },
  { id: 'wood', label: '木托盘' },
  { id: 'blue', label: '青花碟' },
]);
export const mealVessel = (id) => MEAL_VESSELS.find((v) => v.id === id) || MEAL_VESSELS[0];
export const mealAnchors = (count) => Array.from({ length: Math.max(1, count || 4) }, (_, i) => ({ id: `a${i}`, index: i, rot: (i % 2) * 90 }));
export function mealPlateLook(quality) {
  return quality === 'fine' ? { rim: true, garnish: true, label: '摆盘齐整，边上还点了两片薄荷' }
    : quality === 'tasty' ? { rim: false, garnish: true, label: '热气还在往上走' }
    : { rim: false, garnish: false, label: '家常的一盘，分量实在' };
}
export const mealVesselOf = (key) => (key && key.includes('milky') ? MEAL_VESSELS[1] : MEAL_VESSELS[0]);
export function mealGiftLine(resident, dish) {
  return `${resident || '朋友'}吃了一口${dish || '这道菜'}，说下次还想再尝一次。`;
}
export const mealSetPresets = () => [
  { id: 'two', label: '两菜一汤', slots: 3 },
  { id: 'tea', label: '茶点三碟', slots: 3 },
];
export function mealRouteInfo({ surface, dish, count }) {
  return [
    { label: '来源', value: surface || '餐桌' },
    { label: '数量', value: `${count || 0} 份` },
    { label: '返回点', value: '冰箱 · 成品柜' },
    dish ? { label: '桌上', value: dish } : null,
  ].filter(Boolean);
}
export const mealAlbumEntry = (menu, shot) => ({ menu: String(menu || '').slice(0, 200), shot: Number.isSafeInteger(shot) ? shot : null });
export const mealTalkTopics = () => [
  { id: 'taste', label: '聊聊这一口' },
  { id: 'story', label: '聊聊做菜的经过' },
];
export const mealTalkLine = (topic, dish) => (topic === 'story' ? `做${dish || '这道菜'}的时候火候差点过了，还好救回来了。` : `${dish || '这道菜'}咸淡正好，再多一勺就过了。`);
export function mealMovePreview(placed) {
  const list = Array.isArray(placed) ? placed : [];
  return { count: list.length, label: list.length ? `移动桌子会把 ${list.length} 份成品收回冰箱` : '桌上没有成品，可以直接移动' };
}

// ——— 8. 共同事件：两杯慢慢凉的茶 ———
export function teaIntroVariants(recent) {
  return [
    recent ? `诺诺伊：上次你说到${recent}，我一直记着。今晚再坐一会儿吧。` : '诺诺伊：总是站在门口聊天，连茶都顾不上喝。今晚来家里坐一会儿吧。',
    '暖暖：那我来端杯子。桌边留给你的位置，也要留给休息的自己。',
  ];
}
export const teaPourActions = () => [
  { id: 'left-first', label: '先把左边那杯推给她', line: '杯子推过去的时候，她抬手接了一下。' },
  { id: 'both', label: '两杯一起放好', line: '两杯并排放着，热气慢慢缠在一起。' },
];
export const teaSnackRecall = (dish) => (dish ? `把做好的${dish}端上桌，她先看了一眼才拿。` : '桌上只有茶，她说这样也很好。');
export const teaTopics = () => [
  { id: 'rest', label: '说说休息', line: '诺诺伊：修东西的时候总觉得再多做一点就好了。茶凉了才发现天已经黑了。' },
  { id: 'craft', label: '说说手艺', line: '诺诺伊：我更在意它好不好用，好不好看是后来才想到的。' },
  { id: 'today', label: '说说今天', line: '诺诺伊：今天没什么大事，可我现在想起来全是细节。' },
];
export const teaWeatherLine = (rain, night) => (rain ? '雨点落在窗上，屋里的灯显得更暖' : night ? '外面的灯一盏盏亮起来，屋里只剩这一盏' : '下午的光斜进来，落在杯子边上');
export const teaNextLine = (topic, detail) => (topic === 'craft' ? `诺诺伊：昨天说的那道工序，我今天试了一下，果然顺手。` : `诺诺伊：昨天你说到${detail || '休息这件事'}，我记下来了。`);
export const teaMemoryLine = (topic, choice) => `这次我们聊的是${choice || '平常的一天'}。${topic === 'rest' ? '她说要先学会停下来。' : topic === 'craft' ? '她说手艺是用时间换的。' : '她说细节都值得记住。'}`;
export const teaCornerSeed = () => '临走前她提了一句：你家要是也有一盏灯、一张椅子这样的角落就好了。';
export const teaLingerLine = () => '茶已经凉了，两个人还坐着没动。';

// ——— 9. 共同事件：灯与座椅角落 ———
export function cornerNames(lampId, seatId, deco) {
  const lamp = deco?.[lampId], seat = deco?.[seatId];
  return { lamp: lamp?.name || lampId || '灯', seat: seat?.name || seatId || '座椅' };
}
export function cornerSketch(lampName, seatName, gap) {
  return { title: '草图', lines: [`把${lampName}放在靠墙一侧`, `${seatName}离灯 ${gap} 格，抬手能碰到开关`, '椅子前面留一条能走出去的路'] };
}
export const cornerThemes = () => [
  { id: 'read', label: '阅读角', tip: '灯要能照到坐着时手上的书' },
  { id: 'window', label: '看窗角', tip: '椅子侧对窗，白天不用开灯' },
  { id: 'tea', label: '喝茶角', tip: '椅子旁边要放得下一个小几' },
];
export function cornerObservation({ theme, rot, near }) {
  const dir = ['朝北', '朝东', '朝南', '朝西'][((rot || 0) % 4)] || '朝里';
  const themeLine = theme === 'read' ? '光落在书页上，不挡字' : theme === 'window' ? '侧过身就能看见窗外' : '伸手能拿到杯子';
  return `${dir}摆着，${themeLine}${near ? `，旁边还有${near}` : ''}。`;
}
export const cornerVisitLine = (npcName, title) => `${npcName}真的来坐了一次${title ? '——就是「' + title + '」那个角落' : '这个角落'}。`;
export function cornerCompare(before, after) {
  return { before: before || [], after: after || [], note: '初版是两件家具相邻，后来把通道让出来了。' };
}
export const cornerNightLine = (lit) => (lit ? '分享的时候，灯是按存下来的夜里那套亮的' : '灯还没开，先把夜里的氛围保存下来');
export const cornerTitleHint = () => '给这个角落起个短名字，比如「靠窗那一盏」';
export function cornerPassage({ gap, blocked }) {
  return blocked ? { ok: false, tip: '椅子后面被挡住了，往旁边挪一格就能走出去' }
    : gap >= 1 ? { ok: true, tip: '留出了一格通道，坐下以后也走得出来' }
    : { ok: false, tip: '椅子贴得太紧，留出一格会更好坐' };
}
export function cornerLocate({ gx, gz, zone }) {
  return Number.isInteger(gx) && Number.isInteger(gz) ? { label: `屋里的 (${gx}, ${gz})`, zone } : null;
}

// ——— 10. 共同事件：真实合照与分享 ———
export function photoCover(shot) { return Number.isSafeInteger(shot) && shot > 0 ? { shot, label: `第 ${shot} 张合照` } : null; }
export const photoPoses = () => [
  { id: 'stand', label: '并肩站着', line: '她把手放在身前，站得比平时直一点' },
  { id: 'wave', label: '轻轻挥手', line: '她抬起手，像在跟镜头后面的人打招呼' },
  { id: 'lookback', label: '回头笑一下', line: '她被叫到名字才回头，笑得有点意外' },
];
export const photoPreps = () => [
  { id: 'window', label: '在窗边拍' },
  { id: 'garden', label: '在院子里拍' },
  { id: 'prop', label: '带上刚修好的小物件' },
];
export function photoDetailLine({ zone, outfit }) {
  return `${zone === 'build' ? '海风岛' : zone === 'home' ? '院子里' : '屋里'}的光正好，${outfit ? '你穿的那身' : '两个人的影子'}被拉得很长。`;
}
export const photoNextLine = () => '诺诺伊：第一次站到镜头前我其实很紧张，手都不知道放哪。这次好多了。';
export const PHOTO_SEASONS = Object.freeze([
  { id: 'spring', label: '春' }, { id: 'summer', label: '夏' },
  { id: 'autumn', label: '秋' }, { id: 'winter', label: '冬' },
]);
export function photoIndexEntries(shots) { return (shots || []).filter((n) => Number.isSafeInteger(n) && n > 0).slice(-12); }
export const photoStandTool = () => ({ label: '请她站到我右边', line: '她往你右手边挪了半步，肩膀刚好挨着' });
export const photoThemes = () => [
  { id: 'color', label: '同色系', tip: '两个人穿同一个颜色，画面会连起来' },
  { id: 'craft', label: '手艺主题', tip: '把手上的作品一起拍进去' },
];
export const photoStory = (lines, shot) => ({ lines: (lines || []).slice(0, 6), shot: Number.isSafeInteger(shot) ? shot : null });
