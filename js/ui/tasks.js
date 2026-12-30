// 任务总览：把引导任务、居民委托、居民日常、每日订单和来访记录汇到一处，并可以挑一个追踪。
// 这里只读各系统已有的真实进度，不另存一份；追踪的是哪一条记在 S.settings.track。
import { S, bus, save, currentQuest, currentGuide, visitLocked, shopUpgradePrice, getStat, achReward, achievementState } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { arrivalBudget, wardrobeBudget } from '../shared/arrival-budget.js';
import { trackedRoomSet, roomProgress, roomSetKey } from '../shared/room-resonance.js';
import { craftTrackKey, trackedCraftPlan } from '../shared/craft-mats.js';
import { craftPanel } from '../live/craft-panel.js';
import { requestOutfit } from '../shared/request-outfit.js';
import { ACHS, QUESTS, SYSTEM_GUIDES, STYLES } from '../data.js';
import { h, fmt } from '../core/util.js';
import { activeReqs } from '../core/requests.js';
import { COLOR_NAMES, PATTERNS } from '../shared/dye.js';
import { live } from '../live/api.js';
import { dailyDefinition } from '../shared/daily.js';
import { residentLife } from '../live/residents.js';
import { canon } from '../live/canon.js';
import { visitors, VISITORS } from '../live/visitors.js';
import { postSummary } from '../shared/town-post.js';
import { OPEN_LESSONS } from '../shared/town-journey.js';
import { POST_OFFICE } from '../world/town/layout.js';
import { priceTag } from './components/price-tag.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { lunchLocation } from './build-lunch.js';
import { buildQuestProgress } from '../world/build-island-rules.js';
import { BUILD_HOME_DOCK, BUILD_DOCK } from '../world/build-constants.js';
import { getAnimalHousing } from '../shared/homestead.js';
import { getHomesteadNextStep } from '../shared/homestead-next-step.js';
import { cornerSite, streetProgress } from '../shared/resident-corners.js';
import { CROP, FRUIT, selectFieldTarget } from '../shared/farming.js';
import { HOME_LOT } from '../shared/world.js';
import { svg } from './components/svg.js';

// 常去的地方：指路箭头用
const PLACES = {
  cafe: { x: -6.7, z: -9.6, where: '咖啡屋' }, flower: { x: 3.7, z: -10.2, where: '花语小筑' }, tailor: { x: 13.9, z: -9.7, where: '裁缝铺' },
  fish: { x: 6, z: 23.5, where: '码头' }, bakery: { x: 55, z: 0.6, where: '面包房' }, bistro: { x: 18.5, z: 14, where: '奇妙料理屋' }, dye: { x: 36, z: 2.3, where: '奇想染坊' }, boutique: { x: 22, z: 2.6, where: '搭配小屋' },
  fountain: { x: 6, z: 4, where: '许愿喷泉', manual: true, reach: 3.45 }, board: { x: -2.4, z: 2.6, where: '订单板' },
  park: { x: -12.5, z: 20.4, where: '彩虹栈桥' },
  post: { x: POST_OFFICE.doorX, z: POST_OFFICE.doorZ, where: '花愿邮局' },
  yard: { x: -500, z: -4, zone: 'home', where: '后院' },
  farm: { x: -513, z: -3, zone: 'home', where: '菜地' }, recycle: { x: -514.9, z: -9.6, zone: 'home', where: '回收小铺' }, house: { x: 500, z: 0, zone: 'house', where: '屋里' },
};
const STAT_PLACE = {
  plays: 'cafe', stage_clears: 'cafe', endless: 'cafe', flower_orders: 'flower', bread_baked: 'bakery', play_bakery: 'bakery', park_rides: 'park', dye_plays: 'dye',
  watered: 'farm', harvested: 'farm', planted: 'farm', fruits: 'farm', sold: 'recycle', fish_caught: 'fish', play_fish: 'fish', play_cafe: 'cafe', play_flower: 'flower', play_tailor: 'tailor',
  bought_clothes: 'boutique', wishes: 'fountain', placed: 'house', bread_perfect: 'bakery', play_bistro: 'bistro', dye_matches: 'dye', dye_wins: 'dye', dye_cloths: 'dye', dye_area: 'dye', dye_defense_wins: 'dye', dye_pattern_clear: 'dye',
};
const npcPlace = (game, id, name) => () => {
  const n = game.town.npcs.find((x) => x.def.id === id);
  return n ? { x: n.ch.root.position.x, z: n.ch.root.position.z, where: name, npcId: id } : null;
};
const place = (key) => (PLACES[key] ? () => PLACES[key] : null);

function nearbyResident(game, forRequest) {
  const { npcs = [], pos, zone } = game.town || {};
  const origin = zone === 'town' && pos ? pos : PLACES.board;
  const rank = n => {
    const p = n.ch.root.position;
    const preference = forRequest ? ({ ready: 0, offer: 1, active: 2 }[n.rs] ?? 3) : 0;
    return preference * 200 + Math.hypot(origin.x - p.x, origin.z - p.z);
  };
  const nearest = npcs.reduce((best, n) => !best || rank(n) < rank(best) ? n : best, null);
  if (forRequest && nearest?.rs === 'active') {
    const first = activeReqs().find(r => r.id === nearest.def.id);
    if (first) return requestLocation(game, first);
  }
  return nearest && npcPlace(game, nearest.def.id, nearest.def.name);
}

const FIELD_TARGET = {
  harvested: { action: 'harvest' }, watered: { action: 'water' },
  planted: { action: 'plant', fruit: false }, fruits: { action: 'pickFruit', fruit: true },
};

function fieldLocation(game, { cropId, action, fruit }) {
  // 目标随作物成熟和玩家装修变化。刷新间隔只约束逐帧的指路箭头。
  let checked = -Infinity, previous;
  return () => {
    const now = Date.now();
    if (now >= checked && now - checked < 500) return previous;
    checked = now;
    const plots = game.homesteadWorld?.getFieldTargets?.() || [];
    const from = game.town?.zone === 'home' ? game.town.pos : null;
    const target = selectFieldTarget(plots, { cropId, action, fruit, from }) ||
      selectFieldTarget(plots, { cropId, fruit, from });
    if (!target) {
      const where = fruit || FRUIT[cropId] ? '果树田' : '田地';
      previous = { ...PLACES.farm, where, manual: true, arrive: '打开装修，摆放' + where, arriveBtn: '装修' };
      return previous;
    }
    const where = cropId && target.plantId !== cropId ? '准备种' + CROP[cropId].name : target.label || target.name;
    previous = { x: target.position.x, z: target.position.z, zone: 'home', where, manual: true, reach: .95 };
    return previous;
  };
}

function requestLocation(game, r, outfit = requestOutfit(S, r.def, LOCAL_PLAY)) {
  const d = r.def, person = npcPlace(game, r.id, r.npc.name);
  if (r.state === 'ready') return person;
  if (outfit?.gap) return place('cafe');
  if (outfit?.mode === 'shop') return place('boutique');
  if (outfit) return () => ({
    x: game.town.pos.x, z: game.town.pos.z, zone: game.town.zone, manual: true,
    where: '衣橱', arrive: '打开衣橱，穿上' + STYLES[d.style].name + '风' + outfit.next.label, arriveBtn: '衣橱',
  });
  if (d.type === 'deliver') return fieldLocation(game, { cropId: d.crop });
  if (d.type === 'score') return place(d.shop);
  if (d.type === 'fabric') return place('dye');
  if (d.type === 'stat' && d.stat !== 'reqs') return goalLocation(game, d.stat) || person;
  return person;
}

// 接受任务不等于持有相机或已经修好面包房。方向与提示都依据当前可用的入口。
function goalLocation(game, stat) {
  if (FIELD_TARGET[stat]) return fieldLocation(game, FIELD_TARGET[stat]);
  if (stat === 'npc_talk' || stat === 'reqs') return nearbyResident(game, stat === 'reqs');
  if (stat === 'photos') return () => S.live.photo.camera
    ? { x: game.town.pos.x, z: game.town.pos.z, zone: game.town.zone, where: '拍照', arrive: '打开拍照，按下快门', manual: true }
    : { x: VISITORS.laila.x, z: VISITORS.laila.z, where: '莱拉的相机摊' };
  if (stat === 'bread_baked' && !live.project().done) return () => ({ ...PLACES.bakery, where: '面包房工地' });
  return place(STAT_PLACE[stat]);
}

function postTask(game, view) {
  const { reply, phase, next, letter } = view;
  const ready = phase === 'ready', sorting = phase === 'sorting';
  const text = ready ? '回信写好啦，去寄信' : sorting ? '继续拼好邮路' : next.text;
  const hint = next?.key === 'bread_baked' && !live.project().done ? '先到工地建成面包房' : '';
  return {
    key: 'post:' + reply.id, group: '花愿邮局', tag: reply.name, text,
    cur: next?.cur || 0, need: next?.need || 1, ready, coins: letter.coins,
    storySub: hint || letter.name, waitSub: hint, loc: next ? goalLocation(game, next.key) : place('post'),
    open: () => game.ui.postOffice(reply.id), openIcon: 'mail', openLabel: ready ? '去寄信' : sorting ? '继续拼' : '看回信',
  };
}

function resolveQuestWaitDetour(q, now = Date.now()) {
  if (!q?.waitDetour) return null;
  // 只要有一株能收就指回田边，分批播种时不等最后一株成熟。
  let next = Infinity;
  for (const p of Object.values(S.farm || {})) {
    if (!p?.crop || !Number.isFinite(p.t0) || !Number.isFinite(p.dur)) continue;
    next = Math.min(next, p.t0 + p.dur - now);
  }
  if (!Number.isFinite(next) || next <= 0) return null;
  const mins = Math.ceil(next / 60000);
  return {
    sub: `还要约${mins}分钟，${q.waitDetour.action}`,
    loc: { x: q.waitDetour.at[0], z: q.waitDetour.at[1], zone: q.waitDetour.zone || 'town', where: q.waitDetour.where },
  };
}

function budgetLocation(plan) {
  if (plan.zone === 'cafe' || plan.zone === 'boutique') return PLACES[plan.zone];
  // 目标随预算或任务变化。使用固定的空地，离开时才能解除入口高亮。
  const point = plan.zone === 'house' ? PLACES.house : PLACES.yard;
  return { ...point, arrive: plan.arrive, arriveBtn: plan.arriveBtn || '装修', manual: true };
}

function craftTask(game) {
  const plan = trackedCraftPlan(S);
  if (!plan) return;
  const { set, next, ready, total, coinsShort } = plan;
  const building = next?.shop === 'bakery' && (!S.live?.project || !live.project().done);
  const target = next?.shop || (coinsShort ? 'cafe' : 'tailor');
  const destination = building ? { ...PLACES.bakery, where: '面包房工地' } : PLACES[target];
  const material = next && `${next.name} ×${next.missing}`;
  const text = next ? (building ? '先建面包房，再收集' : '还缺') + material
    : coinsShort ? `材料已齐，工费还差 ${fmt(coinsShort)} 噗灵` : '材料已齐，去裁缝铺制作';
  return {
    key: craftTrackKey(set), group: '特殊制作', tag: set.name, text,
    cur: ready, need: total, storySub: '下一站 · ' + destination.where,
    loc: () => destination,
    open: () => craftPanel(game.ui, { setId: set.id }), openLabel: '看图纸',
  };
}

function roomTask(game) {
  const set = trackedRoomSet(S);
  if (!set) return;
  const { done, have, cost, short, next, bonus } = roomProgress(S, set, LOCAL_PLAY);
  if (done) return;
  const first = next.def.name;
  const text = short ? first + '还差 ' + fmt(short) + ' 噗灵' : set.name + ' · 先摆' + first;
  const budget = cost ? '整套还需 ' + fmt(cost) + ' 噗灵' : '无需购买';
  const target = short ? PLACES.cafe : budgetLocation({ zone: set.zone, arrive: '装修 · 选「共鸣」摆' + first });
  return { key: roomSetKey(set), group: '家园共鸣', tag: set.zone === 'house' ? '屋里' : '后院',
    text, gap: short, cur: have, need: set.items.length, storySub: budget + ' · 集齐加 ' + bonus + ' 美化度',
    open: () => game.ui.roomAlbum(set.id), openLabel: '看样板',
    loc: () => target };
}

function pendingAwards(ui) {
  const awards = [];
  const miles = live.milestones().filter(item => item.reached && !item.claimed);
  if (miles.length && ui.homeRewards) awards.push({ key: 'home:prizes', prize: '家园', group: '暖暖的家', text: '家园阶段奖励',
    ready: true, coins: miles.reduce((sum, item) => sum + item.coins, 0), progressLabel: miles.length + ' 档可领',
    storySub: miles.map(item => item.name).join('、'), open: () => ui.homeRewards(), openLabel: '领奖励' });
  const achieved = ACHS.filter(a => achievementState(a) === 1);
  if (achieved.length && ui.achPanel) awards.push({ key: 'town:prizes', prize: '成就', group: '小镇成就', text: '还有 ' + achieved.length + ' 项成就奖励',
    ready: true, coins: achieved.reduce((sum, a) => sum + achReward(a), 0), progressLabel: '可领取',
    storySub: achieved.slice(0, 3).map(a => a.name).join('、'), open: () => ui.achPanel(), openLabel: '看成就' });
  return awards;
}

// 只比较下一笔必需支出。优先让玩家少翻一页，领过一部分后从清单重算。
function fundingHint(gap, awards) {
  if (!(gap > 0) || visitLocked() || globalThis.__nuannuanDecorTransaction) return;
  const one = awards.find(t => t.coins >= gap);
  const rows = one ? [one] : awards;
  const total = rows.reduce((sum, t) => sum + t.coins, 0);
  if (total < gap) return;
  const from = one?.prize || '家园和成就';
  return {
    rows,
    hint: '点手账领' + (one?.prize || '两类') + '奖励 +' + fmt(total),
    note: '还差 ' + fmt(gap) + ' 噗灵，领完' + from + '奖励就够了。也可跟箭头去咖啡屋。',
  };
}

function voyageLocation(game) {
  let checked = -Infinity, previous, state, snapshot;
  const changed = item => item.owned !== (S.crops?.[item.id] || 0);
  return () => {
    if (game.town.zone === 'build') return { ...BUILD_DOCK, zone: 'build', where: '返航小船' };
    // 箭头每帧取坐标。采收后任务事件会重建查询，等作物自然长成时也要能换目标。
    const now = Date.now();
    if (state === S && now >= checked && now - checked < 500 &&
        snapshot.stage === S.buildQuest?.stage && !snapshot.needs.some(changed)) return previous;
    checked = now;
    state = S;
    snapshot = buildQuestProgress(S);
    const source = !snapshot.canAdvance && lunchLocation(game, snapshot.needs, PLACES.farm);
    previous = source || { ...BUILD_HOME_DOCK, zone: 'home', where: '海风岛小船' };
    return previous;
  };
}

function islandQuest(game,island) {
  const ready=island.action==='deliver' && island.canAdvance;
  const missing=island.needs.filter(item=>item.missing).map(item=>item.name+' ×'+item.missing).join('、');
  const stage=island.action==='accept' ? '去码头读信' : island.action==='depart' ? '准备启航' : ready ? '可装便当' : '收集食材';
  const detail=island.action==='deliver' && missing ? '还缺'+missing : '在后院西边的小船旁，'+island.actionLabel;
  return { key:'build-island',group:'海风岛剧情',tag:stage,text:island.titleMain+' · '+island.title,
    cur:island.stage,need:3,ready,storySub:detail,progressLabel:ready?'可装盒':island.stage+'/3',
    waitSub:island.action==='deliver' ? (ready ? '食材齐了，回码头装盒' : detail) : '',
    loc:voyageLocation(game),
    open:()=>bus.emit('buildIslandPanel'),openLabel:'查看蓝图' };
}

export function listTasks(game) {
  const ui = game.ui, out = [];
  const room = roomTask(game);
  const craft = craftTask(game);
  if (craft) out.push(craft);
  const awards = !LOCAL_PLAY && (room || S.quest >= OPEN_LESSONS) ? pendingAwards(ui) : [];
  if (room) out.push({ ...room, funding: fundingHint(room.gap, awards) });
  const q = currentQuest();
  if (q) {
    const detour = resolveQuestWaitDetour(q);
    const plan = arrivalBudget(S, q, game.town.zone, LOCAL_PLAY, q.id === 'q10' ? shopUpgradePrice('cafe') : 0);
    const target = plan && budgetLocation(plan);
    const funding = q.index >= OPEN_LESSONS ? fundingHint(plan?.gap, awards) : null;
    const text = funding && q.id === 'q12' ? '买' + plan.next.label + '还差 ' + plan.gap + ' 噗灵' : plan?.text || q.text;
    const field = FIELD_TARGET[q.stat] ? fieldLocation(game, FIELD_TARGET[q.stat]) : null;
    out.push({ key: q.route ? 'guide:' + q.route : 'guide', group: '花灯旅程', tag: `${q.count}/${QUESTS.length}`, text, funding, cur: q.cur, need: q.need, coins: q.reward, auto: true,
      waitSub: detour ? detour.sub : '',
      roomId: plan?.roomId,
      decorHint: plan?.id && (plan.zone === 'home' || plan.zone === 'house') ? plan : null,
      dressPlan: q.id === 'q12' ? () => wardrobeBudget(S, q.need - getStat('wardrobe'), LOCAL_PLAY) : null,
      waitWatch: Boolean(q.waitDetour),
      storySub: plan?.detail || detour?.sub || q.chapterTitle || '',
      open: () => q.index<=S.quest && ui.storyScene ? ui.storyScene('main_tutorial',q.index) : ui.tutorial?.(q.tutorialId,true),
      openIcon: q.index<=S.quest ? 'clapper' : 'book', openLabel:'主线指引',
      loc: q.at ? () => {
        if (target) return target;
        const liveDetour = resolveQuestWaitDetour(q);
        if (liveDetour) return liveDetour.loc;
        if (field) return field();
        // 房屋扩建会重建蓝图，按当下的交互半径交接，别在距墙三米处提前收起指引。
        const point = q.atId && game.town.inter?.find(i => i.id === q.atId && i.r > 0);
        if (point) return { x: point.x, z: point.z, zone: q.zone, where: q.where, atId: point.id, radius: point.r };
        return { x: q.at[0], z: q.at[1], zone: q.zone, where: q.where, arrive: q.arrive, arriveBtn: q.arriveBtn };
      } : null });
  }
  out.push(...awards);
  const g = currentGuide();
  if (g) out.push({ key: S.settings.track === 'encore:' + g.id ? S.settings.track : 'system-guide', group: '返场演出', tag: `${SYSTEM_GUIDES.filter(i=>S.stats['guide_'+i.id]).length}/${SYSTEM_GUIDES.length}`, text: g.text, cur: g.cur, need: g.need, coins: g.reward, auto: true,
    open: g.arc ? () => ui.storyScene?.(g.arc[0], g.arc[1]) : g.tutorialId ? () => ui.tutorial?.(g.tutorialId, true) : null,
    openIcon: g.arc ? 'clapper' : undefined, openLabel: g.arc ? '支线故事' : '玩法说明',
    loc: () => ({ x: g.at[0], z: g.at[1], where: g.where }) });
  for (const view of postSummary(S).active) out.push(postTask(game, view));
  const island = buildQuestProgress(S);
  const next = getHomesteadNextStep(S);
  out.push({ key: 'homestead', group: '牧场与厨房', tag: next.tag, text: next.text,
    cur: next.cur, need: next.need, ready: false,
    loc: () => {
      if (!next.animalId) return null;
      const housing = getAnimalHousing(S), home = housing.homes.find(h => h.key === housing.assignments[next.animalId]);
      return home ? { x: HOME_LOT.x0 + home.gx + 1, z: HOME_LOT.z0 + home.gz + 2, zone: 'home', where: '这位伙伴的住处' } : null;
    },
    open: () => game.homesteadUI?.openNextStep(), openLabel: next.label });
  // 解锁后海风岛是可随时往返的通行入口，不再作为一条固定的 3/3 任务追踪。
  // 两岸小船和「暖暖的家 → 海风工坊岛」入口仍保留，避免把永久入口误显示成未完成任务。
  if (!island.unlocked) out.push(islandQuest(game,island));
  else if (S.settings.track === 'build-travel' || S.settings.track === 'build-island') out.push({ key: 'build-travel', group: '海风岛通行', tag: '自由往返',
    text: (['home', 'build'].includes(game.town.zone) && Math.hypot(game.town.pos.x - (game.town.zone === 'build' ? BUILD_DOCK.x : BUILD_HOME_DOCK.x), game.town.pos.z - (game.town.zone === 'build' ? BUILD_DOCK.z : BUILD_HOME_DOCK.z)) <= 5) ? (game.town.zone === 'build' ? '已到码头，乘船返回后院' : '已到码头，乘船前往海风岛') : (game.town.zone === 'build' ? '走到岛屿西岸的小船' : '走到后院西边的小船'),
    cur: 0, need: 1, ready: false,
    loc: () => game.town.zone === 'build' ? { ...BUILD_DOCK, zone: 'build', where: '返航小船' } : { ...BUILD_HOME_DOCK, zone: 'home', where: '海风岛小船' },
    open: () => bus.emit('buildIslandPanel'), openLabel: '打开船舱' });
  for (const home of streetProgress(S).homes) {
    const { id, kit, todo, shown, built } = home;
    const key = 'corner:' + id;
    if (!todo && (S.settings.track !== key || !shown)) continue;
    const style = todo || shown;
    out.push({ key, group:'街坊橱窗', tag:kit.name, color:kit.ink,
      text:(todo ? '到' + kit.name + '家门前摆好' : '去看') + '「' + kit[style].title + '」',
      cur:built.length, need:2, ready:false, loc:() => cornerSite(id).door,
      open:() => ui.cornerPanel(id,style), openLabel:'看草图' });
  }
  for (const r of activeReqs()) {
    const d = r.def, ready = r.state === 'ready';
    const dressPlan = !ready && d.type === 'wear' ? () => requestOutfit(S, d, LOCAL_PLAY) : null;
    const outfit = dressPlan?.();
    out.push({ key: 'req:' + r.id, group: '居民委托', tag: r.npc.name, color: STYLES[r.npc.like].color, text: ready ? `回去找${r.npc.name}交付「${d.title}」` : d.text, cur: r.cur, need: r.need, coins: r.reward, ready,
      // 布料委托：一句话说清怎么染出来（单机大乱斗选对颜色并拿第一 / 奇想印花选对图案）
      storySub: !ready && d.type === 'fabric' ? (d.by === 'color' ? `去奇想染坊大乱斗，开局选「${COLOR_NAMES[d.color] || ''}」并染得最多` : `去奇想染坊奇想印花，选「${PATTERNS[d.pattern]?.name || ''}」图案`) : outfit?.summary || d.story || '',
      dressPlan, loc: requestLocation(game, r, outfit), open: () => ui.reqPanel(r.id), openLabel: ready ? '去交付' : '详情' });
  }
  for (const n of residentLife.list()) {
    const d = residentLife.data(n.id);
    if (!d || d.kind !== 'task' || (d.state !== 'doing' && d.state !== 'ready')) continue;
    const ready = d.state === 'ready', step = d.steps.find((s) => s.cur < s.need) || d.steps[0];
    const fieldPlan = n.id === 'he' && d.fieldwork?.plan, source = S;
    const fieldLocation = () => {
      if (source !== S || !fieldPlan?.valid) return null;
      const current = residentLife.data('he')?.fieldwork?.plan;
      const matches = target => target && ['plotKey', 'plotId', 'plantId', 'plantedAt'].every(key => target[key] === fieldPlan.target[key]);
      if (!current?.valid || current.state !== 'doing' || !matches(current.target)) return null;
      const target = game.homesteadWorld?.getFieldTargets?.().find(matches);
      return target?.position ? { x: target.position.x, z: target.position.z, zone: 'home', where: fieldPlan.title || target.name } : null;
    };
    const fieldAvailable = !!fieldPlan && !ready && !!fieldLocation();
    out.push({ key: 'res:' + n.id, group: '居民日常', tag: n.name, color: STYLES[d.npc.like].color, text: ready ? `「${d.title}」完成了，去领奖励` : fieldPlan && !fieldAvailable ? `${d.title}：这块田的情况变了，请重新选择` : `${d.title}：${step.text}`,
      cur: d.steps.reduce((a, s) => a + s.cur, 0), need: d.steps.reduce((a, s) => a + s.need, 0), coins: d.reward.coins || 0, rewardText: d.reward.seed ? '种子 ×' + d.reward.n : '', ready,
      loc: ready ? null : fieldPlan ? fieldAvailable ? fieldLocation : null : goalLocation(game, step.key), open: () => ui.residentPanel(n.id), openLabel: ready ? '领奖励' : fieldPlan && !fieldAvailable ? '重新观察' : '详情' });
  }
  for (const t of live.daily().tasks) {
    if (t.claimed) continue;
    const d = dailyDefinition(t.id);
    const loc = t.done ? place('board') : d.type === 'score' ? place(d.shop) : goalLocation(game, d.stat || d.type);
    out.push({ key: 'daily:' + t.id, group: '每日订单', tag: '现实今天', text: t.done ? `订单完成：${t.text}` : t.text, cur: Math.min(t.cur, t.need), need: t.need, coins: t.reward, ready: t.done,
      loc, open: () => window.__live.dailyPanel(), openLabel: t.done ? '领奖励' : '订单板' });
  }
  for (const t of live.dailyPlan().entries) {
    if (t.stamped) continue;
    const kitchen = t.stat === 'kitchen' && !t.done;
    out.push({ key: 'plan:' + t.id, group: '我的日程', tag: t.label, text: t.done ? t.hint + ' · 去贴贴纸' : t.hint,
      cur: t.cur, need: t.need, ready: t.done, rewardText: '贴纸 ×1',
      loc: t.done ? null : goalLocation(game, t.stat),
      open: kitchen ? () => game.homesteadUI?.openKitchen() : () => window.__live.dailyPanel({ tab: 'schedule' }),
      openLabel: t.done ? '贴上贴纸' : kitchen ? '进厨房' : '看日程' });
  }
  for (const o of live.market().orders) {
    if (o.claimed) continue;
    out.push({ key: 'market:' + o.id, group: '每周集市', tag: '周一换单', text: o.done ? o.title + ' · 可以领奖' : o.desc,
      cur: Math.min(o.cur, o.need), need: o.need, coins: o.coins, ready: o.done, storySub: o.title,
      loc: o.done ? null : goalLocation(game, o.stat),
      open: () => window.__live.dailyPanel({ tab: 'weekly' }), openLabel: o.done ? '领奖励' : '看周单' });
  }
  const c = canon.task(game);
  if (c) out.push(c);
  out.push(...visitors.tasks(game));
  return out;
}

// 当前追踪的任务；记下的那条已经结束时，自动换成下一条（优先引导任务）
export function trackedTask(game, list = listTasks(game)) {
  if (!list.length) return null;
  // 旧档可能仍保存 build-island；解锁后只把它映射到一次性的码头导航，不恢复剧情任务。
  const legacyBuildTrack = S.settings.track === 'build-island' && list.some((t) => t.key === 'build-travel');
  if (legacyBuildTrack) { S.settings.track = 'build-travel'; save(); }
  const track = legacyBuildTrack ? 'build-travel' : S.settings.track;
  // 没手动选时先追主线；主线做完由紧随其后的新玩法引导接班
  return list.find((t) => t.key === track) || list.find((t) => t.key === 'guide' || t.key === 'system-guide') || list.find((t) => t.ready) || list[0];
}

export function taskPanel(game, opts = {}) {
  const ui = game.ui, source = S;
  const outer = opts.onBack ? opts : ui._pendingModalBack;
  if (!opts.onBack && outer) ui._pendingModalBack = null;
  const body = h('div', { class: 'tasks', onkeydown: navigateButtonGrid });
  let panel, filter = opts.filter || 'all', offReplace, offReset;
  const current = () => source === S && !!panel && !panel.veil._closed && body.isConnected;
  const toPanel = (selector, open) => {
    if (!current()) return;
    const scroll = body.querySelector('.tk-list')?.scrollTop || 0;
    panel.close(true);
    const back = () => taskPanel(game, { ...outer, filter, scroll, focusSelector: selector });
    ui.withBack(back, '任务清单', open);
  };
  const follow = key => {
    if (!current()) return;
    const item = listTasks(game).find(t => t.key === key);
    if (!item) { render(); return ui.toast('这件事的进度有变化，请再看看清单。'); }
    S.settings.track = key;
    S.settings.questOff = false;
    save();
    bus.emit('quest');
    panel.close(true);
    const where = item.loc?.()?.where;
    ui.toast(where ? '开始追踪 · ' + where : '已追踪 · ' + item.text);
  };
  function render() {
    const list = listTasks(game), tracked = trackedTask(game, list);
    const ready = list.filter(t => t.ready);
    if (!ready.length) filter = 'all';
    const select = id => {
      if (!current() || !body.contains(header) || filter === id) return;
      if (id === 'ready' && !ready.length) return ui.toast('还没有可交付的任务，先挑一件喜欢的事吧。');
      filter = id;
      render();
      body.querySelector(`[data-task-filter="${filter}"]`)?.focus({ preventScroll: true });
    };
    const filterBtn = (id, title, count) => h('button', {
      class: 'tk-filter', 'data-task-filter': id, 'aria-pressed': String(filter === id),
      onclick: click(() => select(id), 'tab'),
    }, title, h('b', { class: 'num' }, count));
    const header = h('div', { class: 'tk-head tk-head-row' },
      filterBtn('all', '全部', list.length), filterBtn('ready', '可交付', ready.length),
      ui.townAtlas && h('button', {
        class: 'tk-launch tk-atlas', 'data-act': 'open-atlas', 'aria-label': '小镇地图',
        onclick: click(() => toPanel('[data-act="open-atlas"]', () => ui.townAtlas())),
      }, svg('mapPin'), '地图'),
      ui.journeyPanel && h('button', {
        class: 'tk-launch tk-journey', 'data-act': 'open-journey',
        onclick: click(() => toPanel('[data-act="open-journey"]', () => ui.journeyPanel())),
      }, svg('flag'), '花灯旅程'),
      ui.postOffice && h('button', {
        class: 'tk-launch tk-post', 'data-act': 'open-post-office',
        onclick: click(() => toPanel('[data-act="open-post-office"]', () => ui.postOffice())),
      }, svg('mail'), '花愿邮局'),
      ui.storyHub && h('button', {
        class: 'tk-launch', 'data-act': 'open-story-hub',
        onclick: click(() => toPanel('[data-act="open-story-hub"]', () => ui.storyHub('main'))),
      }, svg('book'), '剧情剧场'));
    const visible = filter === 'ready' ? ready : list;
    const whileVisible = fn => (...args) => { if (body.contains(header)) fn(...args); };
    const sorted = visible.slice().sort((a, b) => taskRank(a, tracked) - taskRank(b, tracked));
    const track = whileVisible(follow), open = whileVisible(toPanel);
    const rows = sorted.map(task => taskRow(task, task === tracked, track, open));
    const note = tracked?.funding?.note || '追踪后点箭头自动走近。每日订单按现实日期零点刷新。';
    body.replaceChildren(header, rows.length ? h('div', { class: 'tk-list' }, rows)
      : h('p', { class: 'tk-empty' }, '去广场的订单板看看今天的订单，或者和路上的居民聊聊。'),
    h('p', { class: 'tk-note' }, note));
  }
  render();
  panel = ui.modal(body, { ribbon: '任务清单', cls: 'live-modal task-modal',
    onBack: outer?.onBack, backLabel: outer?.backLabel, onClose: () => { offReplace?.(); offReset?.(); } });
  if (panel.content !== body) return panel;
  const rows = body.querySelector('.tk-list');
  if (rows && opts.scroll) rows.scrollTop = opts.scroll;
  if (opts.focusSelector) body.querySelector(opts.focusSelector)?.focus({ preventScroll: true });
  offReplace = bus.on('stateReplaced', () => panel.close(true));
  offReset = bus.on('reset', () => panel.close(true));
  return panel;
}

function taskRank(task, tracked) {
  if (tracked?.funding?.rows.includes(task)) return -2;
  if (task === tracked && tracked?.funding) return -1;
  if (task.ready) return 0;
  if (task === tracked) return 1;
  return 2;
}

function taskRow(t, on, follow, toPanel) {
  const subtitle = t.storySub || t.loc?.()?.where;
  const progress = t.ready && (!t.progressLabel || !t.need) ? 100 : t.need ? Math.min(100, t.cur * 100 / t.need) : 0;
  const counter = t.progressLabel || (t.ready ? '完成' : fmt(t.cur) + '/' + fmt(t.need));
  const open = () => toPanel(`[data-task-key="${t.key}"] button`, () => t.open());
  return h('div', { class: 'tk-row' + (t.ready ? ' ready' : '') + (on ? ' on' : ''), 'data-task-key': t.key },
    h('div', { class: 'tk-main' },
      h('div', { class: 'tk-source' }, h('em', {}, t.group), t.tag && h('span', {}, t.tag)),
      h('p', {}, t.text),
      subtitle && h('p', { class: 'tk-story-sub' }, subtitle),
      h('div', { class: 'tk-bar' }, h('div', {}, h('i', { style: { width: progress + '%' } })), h('span', { class: 'num' }, counter),
        t.coins ? priceTag(t.coins) : t.rewardText && h('span', { class: 'tk-rw' }, t.rewardText))),
    h('div', { class: 'tk-btns' },
      t.open && h('button', { class: 'btn sm ' + (t.ready ? 'gold' : 'alt'), onclick: click(open) },
        t.openIcon && svg(t.openIcon), t.openLabel),
      (!t.ready || t.loc || !t.open) && h('button', { class: 'btn sm' + (on || t.ready ? ' alt' : ''), 'aria-pressed': String(on),
        disabled: on, onclick: click(() => follow(t.key), 'tab') }, on ? '追踪中' : '追踪')));
}
