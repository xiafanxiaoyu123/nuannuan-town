// 水馆养的是钓鱼图鉴里的投影。馆藏示范只供体验，不写入鱼获、个人特写或商店成绩。
import { FISH } from './fish-catalog.js';
import { NPCS } from './residents.js';

export const AQUARIUM_WATERS = [
  { id:'sunlit', name:'晨光浅滩', guests:['silver','whisker'], note:'柔和的水纹里，最容易看清尾鳍。' },
  { id:'reef', name:'珊瑚花园', guests:['blue','stripe'], note:'在珊瑚丛之间，等两抹不同的颜色交会。' },
  { id:'moon', name:'月下深湾', guests:['lantern','moon'], note:'等鱼群靠近，月光会把它们的轮廓连起来。' }
];

export const WATER_STUDIES = [
  { id:'first', habitat:'sunlit', name:'第一片鳞光', count:1, prompt:'画面里出现一条鱼，按下快门。', caption:'水面刚刚醒，碎金落在了鱼鳞上。' },
  { id:'ripple', habitat:'sunlit', name:'指尖的回声', count:1, action:'attracted', spot:[.32,.49],
    prompt:'轻点左侧圆圈，拍下被涟漪引来的鱼。', caption:'小小的尾巴，替海湾回了一封信。' },
  { id:'crumb', habitat:'sunlit', name:'玻璃糖', count:1, action:'feeding', spot:[.68,.5],
    prompt:'选投喂，再点右侧圆圈，拍下进食的鱼。', caption:'点心沉下去，圆圆的气泡升了起来。' },
  { id:'duo', habitat:'reef', name:'双色交会', count:2,
    prompt:'同时拍到两种鱼。点一下水面，叫它们过来。', caption:'绸带从珊瑚之间穿过，织成一小块花布。' },
  { id:'cluster', habitat:'reef', name:'花园圆舞', count:2, action:'attracted', spot:[.5,.43],
    prompt:'轻点圆圈，让两种鱼聚到圈里再拍。', caption:'谁也没数拍子，舞步却是整齐的。' },
  { id:'friend', habitat:'reef', name:'老朋友', count:1, personal:true, portrait:true,
    prompt:'从布景选一条亲手钓过的鱼，点它跟拍，再拍特写。', caption:'认出它了。在另一片水面，我们见过一次。' },
  { id:'midnight', habitat:'moon', name:'月光夜宵', count:2, action:'feeding',
    prompt:'投一撮小鱼食，拍到两种鱼同时进食。', caption:'两盏小灯，悄悄赴了同一场夜宴。' },
  { id:'constellation', habitat:'moon', name:'会游的星座', count:3, personal:true, action:'attracted', spot:[.5,.5],
    prompt:'布置三种鱼，点圆圈把三种都引入镜。', caption:'笔尖刚连上第三颗星，星座就转了个弯。' },
  { id:'feast', habitat:'moon', name:'满月之席', count:4, personal:true, action:'feeding',
    prompt:'布置四种鱼，投喂后拍下四种同席。', caption:'海湾装得下所有的相遇，也装得下一整个月亮。' }
];

const ids = new Set(FISH.map(f=>f.id));
const water = id => AQUARIUM_WATERS.find(w=>w.id===id);
const validObject = v => v && typeof v==='object' && !Array.isArray(v);
const speciesList = list => Array.isArray(list) && list.length<=4 && new Set(list).size===list.length && list.every(id=>ids.has(id));
const validLength = n => Number.isFinite(n) && n>0 && n<=10000;

export function aquariumFish(state) {
  const caught = state.live?.book?.fish || {};
  return FISH.filter(f=>Number.isSafeInteger(caught[f.id]) && caught[f.id]>0).map(f=>f.id);
}

// 老版本没有对保留鱼做完整校验。无法核实的旧记录留在原档，不据此生成可交付物。
export function keptFish(state) {
  const kept = state.live?.fishKeep;
  const caught = state.live?.book?.fish?.[kept?.fishId];
  if (!kept || !ids.has(kept.fishId) || !Number.isSafeInteger(caught) || caught<1) return null;
  if (!['home','gift'].includes(kept.mode) || !validLength(kept.lengthCm)) return null;
  return kept;
}

export function homeSchool(state) {
  const custom = state.live?.aquarium?.fish;
  if (custom?.length) return custom;
  const kept = keptFish(state);
  return kept?.mode==='home' ? [kept.fishId] : [];
}

export function fishRecipient(state, id) {
  return NPCS.some(person=>person.id===id) && !state.live?.aquarium?.prints?.[id];
}

export function canSendFish(state) {
  return NPCS.some(person=>!state.live?.aquarium?.prints?.[person.id]);
}

export function aquariumSchool(layout) {
  return layout.fish.length ? layout.fish : water(layout.habitat).guests;
}

export function aquariumArchiveError(state) {
  if (!state?.live || !Object.hasOwn(state.live,'aquarium')) return '';
  const entry = state.live.aquarium;
  if (!validObject(entry) || !water(entry.habitat)) return '水域不在名录中';
  if (Object.keys(entry).some(key=>!['habitat','fish','notes','portraits','prints'].includes(key))) return '水馆含未知记录';
  const own = new Set(aquariumFish(state));
  if (!speciesList(entry.fish) || entry.fish.some(id=>!own.has(id))) return '请从已钓到的鱼里选至多四种';
  if (!validObject(entry.notes) || !validObject(entry.portraits)) return '观察册格式无效';
  if (entry.prints!==undefined && !validObject(entry.prints)) return '鱼笺格式无效';
  for (const [id,item] of Object.entries(entry.prints || {})) {
    if (!NPCS.some(n=>n.id===id) || !validObject(item) || Object.keys(item).length!==2 ||
        !own.has(item.fishId) || !validLength(item.lengthCm)) return '居民鱼笺与图鉴不符';
  }
  for (const [id,habitat] of Object.entries(entry.portraits)) {
    if (!own.has(id) || !water(habitat)) return '鱼类特写与图鉴不符';
  }
  for (const [id,seen] of Object.entries(entry.notes)) {
    const task = WATER_STUDIES.find(t=>t.id===id);
    if (!task || !speciesList(seen) || seen.length!==task.count) return '观察页缺少对应鱼种';
    const guest = !task.personal && seen.every(f=>water(task.habitat).guests.includes(f));
    if (!guest && seen.some(f=>!own.has(f))) return '观察页与图鉴不符';
    if (task.portrait && !entry.portraits[seen[0]]) return '跟拍记录缺少特写';
  }
  return '';
}

export function aquariumGoal(task, rect) {
  if (!task?.spot || !rect?.width || !rect?.height) return null;
  const [u,v] = task.spot;
  return {
    x:rect.left + rect.width*u, y:rect.top + rect.height*v,
    radius:Math.min(rect.width*.25, rect.height*.34, Math.max(92,rect.height*.25))
  };
}

// 框内位置来自当前相机投影。只做过点击、鱼在画面外、同种伴游重复出现都不算合影。
export function inspectShoal({ task, layout, focus, rect, sightings }) {
  const school = aquariumSchool(layout);
  const frame = sightings.filter(f=>f.visible && school.includes(f.id) &&
    f.x>=rect.left && f.x<=rect.left+rect.width && f.y>=rect.top && f.y<=rect.top+rect.height);
  const portrait = layout.fish.includes(focus) && frame.some(f=>f.id===focus) ? focus : '';
  const target = aquariumGoal(task,rect);
  const valid = task && task.habitat===layout.habitat && (!task.personal || layout.fish.length>=task.count);
  const matches = valid ? frame.filter(f=>
    (!task.portrait || f.id===portrait) &&
    (!task.action || f[task.action]) &&
    (!target || Math.hypot(f.x-target.x,f.y-target.y)<=target.radius)
  ) : [];
  const seen = [...new Set(matches.map(f=>f.id))];
  const complete = valid && seen.length>=task.count;
  return {
    portrait, visible:[...new Set(frame.map(f=>f.id))],
    seen, note:complete ? task.id : '', subjects:complete ? seen.slice(0,task.count) : []
  };
}

export function nextStudy(entry, layout, habitat) {
  const unfinished = WATER_STUDIES.filter(t=>!entry.notes[t.id] && (!habitat || t.habitat===habitat));
  const ready = unfinished.filter(t=>t.personal ? layout.fish.length>=t.count : aquariumSchool(layout).length>=t.count);
  return ready.find(t=>t.habitat===layout.habitat) || ready[0] || unfinished[0] || null;
}
