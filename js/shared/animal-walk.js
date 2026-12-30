// 家园散步的瞬态规则。位置由真实场景确认；不修改存档、经济或模型。
import { ANIMAL } from './homestead.js';
import { townClock } from './festival-calendar.js';
import { townWeather, weatherDay } from './town-weather.js';

const PERSONALITIES = Object.freeze({
  shy: { followDistance: 1.45, arrivalLine: '先望望你，再放心地靠近，安静地陪你待了一会儿。' },
  friendly: { followDistance: .95, arrivalLine: '轻轻靠近你，像是也很喜欢一起停下来的这一刻。' },
  lively: { followDistance: 1.2, arrivalLine: '好奇地看了看这个角落，又回头等你一起发现。' },
});
const ARRIVAL_LINES = {
  home: {
    shy: '回到熟悉的住处旁，它悄悄挨近你，终于放松下来。',
    friendly: '在熟悉的住处旁，它亲昵地靠着你，像在邀请你常来。',
    lively: '熟悉的住处也藏着新鲜事，它好奇地张望，又回头等你。',
  },
  hay: {
    shy: '干草散着暖暖的气息，它试探着靠近，安心陪你停一会。',
    friendly: '柔软的干草让它放松下来，它靠近你，共享这一刻暖意。',
    lively: '它好奇地探看蓬松干草，又回头望你，仿佛发现了小天地。',
  },
  trough: {
    shy: '到了熟悉的食槽旁，它先看看你，再放心地探头瞧一瞧。',
    friendly: '它探头看看食槽，又亲昵地靠近你，享受你留步的陪伴。',
    lively: '食槽边的小动静引起它的好奇，它探头看看，又回身等你。',
  },
  flowers: {
    shy: '花箱边飘来淡淡花香，它小心地凑近，安静陪你看一会。',
    friendly: '它陪你靠近盛开的花箱，轻轻探看花朵，像也舍不得离开。',
    lively: '花箱里鲜亮的颜色吸引了它，它好奇地探看，又抬头望你。',
  },
};
const STOP_KINDS = ['home', 'hay', 'trough', 'flowers'];
const point = p => p !== null && typeof p === 'object' && !Array.isArray(p) && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.x) <= 10000 && Math.abs(p.z) <= 10000;
const copyPoint = p => ({ x: p.x, z: p.z });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const text = (s, max) => typeof s === 'string' && s.length > 0 && s.length <= max;
const own = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
export function animalWalkPersonality(personality) { return own(PERSONALITIES, personality) ? { ...PERSONALITIES[personality] } : null; }
export function animalWalkEventError(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event) || Object.keys(event).length !== 3 || !['type', 'distance', 'stopKinds'].every(k => Object.hasOwn(event, k)) || event.type !== 'animal_walk') return '散步事件字段无效';
  if (!Number.isFinite(event.distance) || event.distance < 1.6 || event.distance > Number.MAX_SAFE_INTEGER) return '散步路程无效';
  if (!Array.isArray(event.stopKinds) || event.stopKinds.length < 1 || event.stopKinds.length > 4 || Array.from(event.stopKinds).some(k => typeof k !== 'string' || !STOP_KINDS.includes(k)) || new Set(event.stopKinds).size !== event.stopKinds.length) return '散步停留地点无效';
  return null;
}
export function createAnimalWalk(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { animalId, kind, personality, start } = input;
  if (!text(animalId, 80) || !/^[a-z][a-z0-9_-]*$/.test(animalId) || !own(ANIMAL, kind) || !own(PERSONALITIES, personality) || !point(start)) return null;
  return { animalId, kind, personality, distance: 0, stopSeconds: 0, stopKey: null, visitedKeys: [], stopKinds: [], lastAnimal: copyPoint(start), lastPlayer: null, paused: false, status: 'following' };
}
const result = (session, status, line, event = null) => ({ session: { ...session, status }, status, line, event });
export function advanceAnimalWalk(session, frame) {
  if (!session || session.status === 'cancelled') return result(session || {}, 'cancelled', '这次散步已经结束。');
  if (!frame || !point(frame.player) || !point(frame.animal)) return result(session, 'cancelled', '位置变化了，等站稳以后再邀请它散步吧。');
  const next = { ...session, visitedKeys: [...session.visitedKeys], stopKinds: [...session.stopKinds], lastAnimal: copyPoint(frame.animal), lastPlayer: copyPoint(frame.player) };
  if (frame.eligible !== true) return result({ ...next, paused: true }, 'paused', '先歇一下，回来再一起走。');
  if (session.paused) return result({ ...next, paused: false }, 'following', '它还在身边，慢慢走就好。');
  const dt = Number.isFinite(frame.dt) ? Math.max(0, Math.min(.1, frame.dt)) : 0;
  if (!dt) return result(next, 'following', '它在等你慢慢走。');
  const moved = distance(session.lastAnimal, frame.animal), playerMoved = session.lastPlayer ? distance(session.lastPlayer, frame.player) : 0;
  if (moved > 1 || session.lastPlayer && playerMoved > 2) return result(next, 'cancelled', '位置一下变远了，这次先歇歇，再从身边邀请它吧。');
  next.distance += moved;
  const stopped = moved / dt <= .07 && playerMoved / dt <= .10;
  const stop = frame.stop;
  const validStop = stop && text(stop.key, 160) && typeof stop.kind === 'string' && STOP_KINDS.includes(stop.kind) && text(stop.name, 60) && point(stop.position);
  const nearby = validStop && distance(frame.player, stop.position) <= 2.2 && distance(frame.animal, stop.position) <= 2.2 && distance(frame.player, frame.animal) <= 2.5;
  if (!nearby || frame.blocked === true || !stopped) {
    next.stopKey = null; next.stopSeconds = 0;
    if (frame.blocked) return result(next, 'waiting', '前面过不去，沿原路回到伙伴身边，再带它换条路吧。');
    if (frame.detour) return result(next, 'following', '它在沿小路绕弯，慢一点等它吧。');
    const apart = distance(frame.player, frame.animal) > 2.5;
    return result(next, 'following', apart ? '它正在跟上来，慢一点等它吧。' : '慢慢走，到喜欢的角落一起停一会儿。');
  }
  if (next.visitedKeys.includes(stop.key)) return result({ ...next, stopKey: stop.key, stopSeconds: 2.2 }, 'arrived', ARRIVAL_LINES[stop.kind][next.personality]);
  if (next.distance < 1.6) return result({ ...next, stopKey: null, stopSeconds: 0 }, 'following', '先一起走一小段，再在喜欢的角落歇歇。');
  next.stopSeconds = (session.stopKey === stop.key ? session.stopSeconds : 0) + dt;
  next.stopKey = stop.key;
  if (next.stopSeconds < 2.2 - 1e-9) return result(next, 'settling', `在${stop.name}旁停一停，它正慢慢放松。`);
  next.stopSeconds = 2.2; next.visitedKeys.push(stop.key);
  if (!next.stopKinds.includes(stop.kind)) next.stopKinds.push(stop.kind);
  const event = { type: 'animal_walk', distance: next.distance, stopKinds: [...next.stopKinds] };
  return result(next, 'arrived', ARRIVAL_LINES[stop.kind][next.personality], event);
}

// ═══════════ 第 16 组：带动物散步的 10 项切片（纯规则 / 文案，不改变上面的瞬态推进）═══════════
// 1) 可选短路线与独特停留事件
export const WALK_ROUTES = Object.freeze([
  { id: 'flower_loop', name: '花箱小环线', stops: ['flowers', 'home'], minutes: 2,
    event: 'sniff_flowers', line: '绕花箱一圈，正好够它闻两次花。' },
  { id: 'hay_rest', name: '干草垛歇脚', stops: ['hay', 'trough'], minutes: 2,
    event: 'hay_nap', line: '走到干草垛就慢下来，它想在这儿趴一会儿。' },
  { id: 'orchard_edge', name: '果园边散步', stops: ['home', 'hay', 'flowers'], minutes: 3,
    event: 'watch_fruit', line: '果树边的风带着甜味，适合走长一点。' },
]);
const perStyle = {
  shy: { explore: .35, wait: '它先站在原地看你走两步，再跟上来。', route: 'flower_loop', trust: '你放慢速度时，它会偷偷靠近半步。' },
  friendly: { explore: .6, wait: '你停下它就停下，头一直朝着你的方向。', route: 'hay_rest', trust: '你等它的时候，它会把头靠在你腿边。' },
  lively: { explore: .9, wait: '它总想先跑去看前面那个角落，再回头等你。', route: 'orchard_edge', trust: '你陪它多绕一次，它会绕着你转半圈。' },
};
// 4) 个性影响探索倾向、等待方式与偏好路线
export function walkStyleFor(personality, kind) {
  const style = perStyle[personality] || perStyle.friendly;
  const extra = kind === 'chicken' || kind === 'duck' ? '它会对地面的小东西更敏感，常低头啄两下。'
    : kind === 'cat' ? '它会挑有阳光的地方停，走路几乎没有声音。'
      : kind === 'dog' ? '它会边走边回头确认你跟上了没有。'
        : '它走得很稳，遇到窄路会自己减速。';
  return { ...style, personality: perStyle[personality] ? personality : 'friendly', kindLine: extra };
}
const WALK_PERIODS = { '清晨':'dawn', '白天':'day', '黄昏':'dusk', '夜晚':'night' };
export function walkConditions(state) {
  const sky = townWeather(state);
  const { part, hour } = townClock(state.clock);
  const timeOfDay = part === '白天' && hour < 12 ? 'morning' : WALK_PERIODS[part];
  return { season:weatherDay(state.gday).season, weather:sky.kind, timeOfDay, sky:sky.label };
}

// 天气变化时更新见闻，正在走的路线仍按出发时的决定。
export function walkObservation({ season = 'spring', weather = 'clear', timeOfDay = 'day' } = {}) {
  const seasonText = { spring: '花箱边多了一层新芽', summer: '草丛深处响起虫鸣', autumn: '果树下落着薄薄一层果香', winter: '干草垛冒着白色的呼吸' }[season] || '院子安静得能听见脚步';
  const weatherText = { rain: '雨点打在叶子上，它抖了抖耳朵', snow: '雪落在它的脚印里', wind: '风把气味吹散，它抬头闻了很久', cloudy:'云影轻轻掠过草地' }[weather] || '它的影子跟着一起走';
  const timeText = {
    dawn: '清晨的露水还没干', morning: '上午，鸟儿们轮流唱歌', day: '午后，院子渐渐热闹起来',
    dusk: '黄昏渐渐安静下来', night: '夜里能听清脚步声'
  }[timeOfDay] || '院子渐渐安静下来';
  return { season, weather, timeOfDay, seasonText, weatherText, timeText, line: `${timeText} · ${weatherText} · ${seasonText}` };
}
// 1) + 8) 选出这条散步的路线：个性偏好的路线优先，天气差时换短路线
export function walkRouteFor({ personality = 'friendly', kind = 'dog', weather = 'clear', timeOfDay = 'day', season = 'spring' } = {}) {
  const style = walkStyleFor(personality, kind);
  const preferred = WALK_ROUTES.find((route) => route.id === style.route) || WALK_ROUTES[0];
  const short = weather === 'rain' || weather === 'snow' ? WALK_ROUTES[0] : preferred;
  return {
    route: short, style, observation: walkObservation({ weather, timeOfDay, season }),
    line: `${short.name} · ${short.line}${weather === 'rain' || weather === 'snow' ? '（路滑，今天走最短的一条）' : ''}`,
  };
}
// 2) 地点记忆：同一条路线走第二次，动物对具体地点有反应，而不只按设施类型说话
export function walkPlaceMemory(record = {}) {
  const visits = record && typeof record === 'object' && record.visits && typeof record.visits === 'object' ? record.visits : {};
  const known = Object.entries(visits).filter(([, n]) => Number(n) > 0).sort((a, b) => Number(b[1]) - Number(a[1]));
  if (!known.length) return { known: 0, top: null, line: '第一次走这条路线，它还在认路。' };
  const [topKey, topCount] = known[0];
  return {
    known: known.length, top: topKey, topCount: Number(topCount),
    line: `它记得${topKey}：已经来过 ${Number(topCount)} 次，这次会自己先往那边走。`,
  };
}
// 3) 散步中的临时事件：闻花 / 停步观察 / 小发现（都可选响应，不逼玩家操作）
export function walkBeatFor({ routeId = 'flower_loop', stopKind = 'flowers', personality = 'friendly', weather = 'clear', seen = [] } = {}) {
  const pool = [];
  if (stopKind === 'flowers') {
    pool.push({ id: 'sniff', text: '它把鼻子埋进花里，鼻尖沾了一点黄。', reply: '蹲下来看它闻的是哪一朵' });
    pool.push({ id: 'butterfly', text: '一只蝴蝶落在花箱边，它的耳朵先动了一下。', reply: '站着别动，看蝴蝶什么时候飞' });
  }
  if (stopKind === 'hay') pool.push({ id: 'nap', text: '它在干草上转了两圈，才慢慢趴下。', reply: '把草往它身下拢一拢' });
  if (stopKind === 'trough') pool.push({ id: 'drink', text: '它喝了两口，抬头看你一眼，又低头。', reply: '等它喝完再走' });
  if (stopKind === 'home') pool.push({ id: 'door', text: '到家门口，它停下来回头看你，像是在问要不要再走一圈。', reply: '再陪它绕半圈' });
  if (weather === 'rain') pool.push({ id: 'shake', text: '它抖了抖毛，水珠溅到你鞋上。', reply: '往屋檐下挪两步' });
  if (personality === 'lively') pool.push({ id: 'chase', text: '一只小虫飞过，它追了半步又自己停下。', reply: '笑着说“回来”' });
  if (routeId === 'orchard_edge') pool.push({ id: 'fruit', text: '果树下有颗掉落的果子，它闻了闻没有吃。', reply: '捡起来放回树根旁' });
  const fresh = pool.filter((beat) => !seen.includes(beat.id));
  const pick = fresh[0] || pool[0] || { id: 'none', text: '它在你身边安静走着。', reply: '继续慢慢走' };
  return { ...pick, fresh: !seen.includes(pick.id), choices: [pick.reply, '什么都不做，继续走'] };
}
// 5) 耐心等待的回报：玩家放慢速度、在停留点等够时间，动物会主动靠近
export function walkPatienceReward(session = {}) {
  const stopSeconds = Number(session.stopSeconds) || 0;
  const distance = Number(session.distance) || 0;
  const waited = stopSeconds >= 2.2;
  return {
    waited, distance: Math.round(distance * 10) / 10,
    trust: waited ? 'trusted' : distance >= 6 ? 'warming' : 'new',
    anim: waited ? 'approach' : 'wait',
    line: waited ? '它主动靠近了半步，把头轻轻抵在你的手边。'
      : distance >= 6 ? '它已经熟悉你的脚步，会跟得更近一点。'
        : '它还在观察你，多等一会儿会更亲近。',
  };
}
// 6) 少量训练口令，让反复散步有成长目标
export const WALK_TRICKS = Object.freeze([
  { id: 'come', name: '过来', need: 1, line: '学会「过来」：走远一点再叫，它会小跑回来。' },
  { id: 'wait', name: '等等', need: 3, line: '学会「等等」：到停留点会自己坐好。' },
  { id: 'look', name: '看那边', need: 6, line: '学会「看那边」：会跟着你指的方向转头。' },
]);
export function walkTrainingFor(record = {}) {
  const walks = Math.max(0, Math.floor(Number(record.walks) || 0));
  const learned = WALK_TRICKS.filter((trick) => walks >= trick.need);
  const next = WALK_TRICKS.find((trick) => walks < trick.need) || null;
  return {
    walks, learned: learned.map((trick) => trick.id), learnedNames: learned.map((trick) => trick.name),
    next, nextText: next ? `再散步 ${next.need - walks} 次可学会「${next.name}」` : '三个口令都学会了',
    line: learned.length ? `已学会：${learned.map((trick) => trick.name).join('、')}` : '还没有口令：先一起走一次',
  };
}
// 7) 散步卡：路线 + 停留 + 可回看的一张卡（照片位留给人自己拍）
export function walkCard(session = {}, extra = {}) {
  const stopKinds = Array.isArray(session.stopKinds) ? session.stopKinds : [];
  const distance = Math.max(0, Number(session.distance) || 0);
  const route = WALK_ROUTES.find((item) => item.id === extra.routeId) || WALK_ROUTES[0];
  return {
    routeId: route.id, routeName: route.name,
    line: `${route.name} · 走了 ${Math.round(distance * 10) / 10} 米 · 停留 ${stopKinds.length} 处`,
    stops: stopKinds, photoSlot: extra.photo ? '已放合影' : '留一个合影位：把动物叫到身边再拍',
    share: extra.friendName ? `可以给 ${extra.friendName} 看这张散步卡` : '散步卡只存在本机，愿意时再分享',
  };
}
// 9) 不同物种的独有行为
export const SPECIES_BEHAVIOR = Object.freeze({
  chicken: { move: 'peck', line: '走两步啄一下地面，像在检查路况。' },
  duck: { move: 'waddle', line: '走得摇摇晃晃，遇到水洼会停下来踩两下。' },
  cat: { move: 'sneak', line: '走路没声音，专挑有太阳的墙根。' },
  dog: { move: 'trot', line: '小跑两步就回头，确认你还在后面。' },
  cow: { move: 'slow', line: '走得慢，但一步比一步稳。' },
  goat: { move: 'climb', line: '看到矮台阶就想上去站一站。' },
  sheep: { move: 'flock', line: '会贴着你的影子走，像跟着一小片阴凉。' },
  rabbit: { move: 'hop', line: '走一段跳一下，耳朵一直朝声音转。' },
  alpaca: { move: 'gaze', line: '走得很直，偶尔停下来远远看一会儿。' },
});
export function walkSpeciesMove(kind) {
  return SPECIES_BEHAVIOR[kind] || { move: 'walk', line: '安静地跟在你身侧。' };
}
// 10) 社交展示：给朋友看的散步纪念或共同合影，优先于打卡奖励
export function walkSocialCard(card = {}, friendName = '') {
  if (!card || !card.routeName) return { ok: false, line: '还没有散步卡可以分享。' };
  const name = typeof friendName === 'string' && friendName.trim() ? friendName.trim().slice(0, 12) : '';
  return {
    ok: true, title: `${card.routeName} · 散步纪念`,
    line: name ? `${name} 可以看到这张散步卡（不含任何奖励或进度）` : '把散步卡留在本机相册，等朋友来访时一起看',
    owns: card.stops || [],
  };
}
