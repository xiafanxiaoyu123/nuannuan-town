// 自宅家具布置顾问面板、家具换色、普通家具激活分发、交互标签与射线拾取辅助。
import { S, bus, save, visitLocked } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { h, squashPulse } from '../core/util.js';
import { DECO } from '../data.js';
import { decorIcon } from '../core/icons.js';
import { applyDecorVariant } from '../models/props.js';
import { openPiano } from './piano.js';
import { PHOTO_THEMES, photoThemeIndex } from '../shared/save-compat.js';
import * as DP from '../world/decor-slices.js';
import { decorPlanMap } from '../ui/decor-plan-map.js';
import { previewGroup, applyGroup } from '../world/decor/group-edit.js';
import { SWATCH_FAMILIES, SWATCHABLE_IDS } from '../shared/home-themes.js';

const VASE_FLOWERS = [
  { id: 'rose', name: '星光玫瑰' },
  { id: 'sunflower', name: '向日葵' },
  { id: 'tulip', name: '郁金香' },
  { id: 'lavender', name: '薰衣草' },
  { id: 'moonflower', name: '月见花' },
  { id: 'strawberry', name: '甜心红果枝' },
];

// 家具交互主标签表（消除散装 if-else，保持文案 100% 一致）
const PROP_LABELS = {
  bed: '上床休息',
  vanity: '打开衣柜 · 换装',
  wardrobe: '打开衣柜 · 换装',
  kitchen_fridge: '打开食材与成品柜',
  kitchen_stove: '烹制田园料理',
  kitchen_island: '烹制田园料理',
  flower_vase: '更换瓶中鲜花',
  photo_frame: '切换画框风景',
  easel: '切换画框风景',
  fountain: '欣赏水景 · 许愿',
  goldfountain: '欣赏水景 · 许愿',
  wishing: '欣赏水景 · 许愿',
  momohut: '看看大喵的小窝',
  birdbath: '添一点清水',
  gramophone: '挑一张唱片 · 播放留声机',
  sd_phono: '挑一张唱片 · 播放留声机',
  bookshelf: '走到书架前 · 挑一本书',
  beehive: '查看蜂箱授粉范围',
  scarecrow: '查看稻草人守护',
  sideboard: '打开餐边柜 · 泡一壶茶',
  piano: '弹奏钢琴 · 自由演奏',
  catbed: '陪大喵玩一会儿',
  coffee: '在茶几上泡一壶茶',
  dining: '在餐桌用餐',
  tv: '打开电视 · 换台',
  fireplace: '看看壁炉 · 添柴',
  windowseat: '在飘窗边看看窗外',
  teacart: '推过茶车 · 泡一壶茶',
  musicbox: '打开星光八音盒 · 挑一支曲子',
};

// 单次动作+气泡提示类家具的数据表（电视、唱片机、壁炉、飘窗、茶具改走 furniture-closeup.js 的拟真特写）
const SIMPLE_PROP_ACTIONS = {
  fountain: { anim: 'cheer', dur: 0.8, sfx: 'water', toast: '清澈的水花在阳光下闪闪发光，心情也跟着明朗起来' },
  goldfountain: { anim: 'cheer', dur: 0.8, sfx: 'water', toast: '清澈的水花在阳光下闪闪发光，心情也跟着明朗起来' },
  wishing: { anim: 'cheer', dur: 0.8, sfx: 'water', toast: '清澈的水花在阳光下闪闪发光，心情也跟着明朗起来' },
  momohut: { anim: 'cheer', dur: 0.8, sfx: 'pop', toast: '大喵在小窝门口伸了个懒腰，满足地眯起眼睛' },
  birdbath: { anim: 'carry', dur: 0.7, sfx: 'water', toast: '给飞鸟浴盆添了些清水，小鸟们一定会喜欢' },
  beehive: { anim: 'cheer', dur: 0.7, toast: '甜心蜂箱嗡嗡作响，正在为周围 5 米内的田块加速授粉 (+10% 生长与额外收成)' },
  scarecrow: { anim: 'wave', dur: 0.7, toast: '大喵稻草人精神抖擞地守护着菜地，周围田块更容易长出闪耀与巨大作物！' },
  catbed: { anim: 'cheer', dur: 0.8, toast: '大喵钻进小窝打了个滚，尾巴都翘起来了' },
};

// 互动时家具轻轻一弹。基准缩放第一次就记下，连点时不会把弹到一半的尺寸当成原尺寸；非等比缩放的模型不弹。
function pulse(obj) {
  const sc = obj?.scale;
  if (!sc) return;
  if (obj.userData.pulseBase === undefined) {
    if (sc.x !== sc.y || sc.x !== sc.z) return;
    obj.userData.pulseBase = sc.x;
  }
  squashPulse(obj, 0.1, 0.24, obj.userData.pulseBase);
}

// 小景先在平面图上选落点。箭头和图上点击共用同一偏移量，确认时回到正式装修事务。
function groupEditor(decor, group, edit) {
  const { entries, bounds } = group;
  const { minX, minZ, width: cols, depth: rows } = bounds;
  const plan = { placed: S[decor.pk], floor: S[decor.fk], walls: decor.cfg.key === 'house' ? S.wallsIn : [] };
  const canvas = h('div', { class: 'ds-group-map' });
  const move = h('button', { class: 'btn sm', 'data-ds-group-edit': 'move', onclick: () => edit(entries, offset, 'move') }, '整组移动');
  const clone = h('button', { class: 'btn sm alt', 'data-ds-group-edit': 'copy', onclick: () => edit(entries, offset, 'copy') }, '取库存复制');
  const status = h('p', { class: 'ds-group-status', role: 'status' });
  const marker = h('b', { class: 'ds-group-marker' });
  let offset;
  function locate(x, z) {
    const x0 = Math.max(0, Math.min(decor.lot.cols - cols, x));
    const z0 = Math.max(0, Math.min(decor.lot.rows - rows, z));
    offset = { dx: x0 - minX, dz: z0 - minZ };
    const rect = { x0, z0, cols, rows };
    const onPick = (px, pz) => locate(px - Math.floor(cols / 2), pz - Math.floor(rows / 2));
    canvas.replaceChildren(decorPlanMap(plan, decor.lot, { label: '在平面图选择小景新位置', rect, onPick }));
    marker.textContent = `落点 ${x0 + 1} 列 · ${z0 + 1} 行`;
    const moved = previewGroup(decor, entries, offset, 'move');
    const copied = previewGroup(decor, entries, offset, 'copy');
    move.disabled = !moved.ok;
    clone.disabled = !copied.ok;
    status.textContent = !moved.ok && moved.error === copied.error ? moved.error
      : '移动' + (moved.ok ? '可用' : ' · ' + moved.error) + '。复制' + (copied.ok ? '可用，只取库存。' : ' · ' + copied.error);
  }
  locate(minX + (bounds.maxX + cols < decor.lot.cols ? cols : -cols), minZ);
  const arrows = [['←', -1, 0, '左移'], ['↑', 0, -1, '上移'], ['↓', 0, 1, '下移'], ['→', 1, 0, '右移']];
  return h('div', { class: 'ds-group-editor', 'data-ds-group': '' }, canvas,
    h('div', {},
      h('b', {}, `组内 ${entries.length} 件，占 ${cols} × ${rows} 格`),
      h('p', {}, '移动与复制预览 · 点图选落点，进入装修后可以撤销。'), marker,
      h('div', { class: 'ds-arrows' }, arrows.map(([label, x, z, aria]) => h('button', {
        class: 'btn sm alt', 'aria-label': aria + '一格', onclick: () => locate(minX + offset.dx + x, minZ + offset.dz + z),
      }, label))),
      status, h('div', { class: 'ds-group-actions' }, move, clone)));
}

export function createFurnitureStudio(ctx) {
  const {
    game, ui, town, SEATS, LAMPS, READERS, records, off,
    currentDecor, available, present, sameFloor, points, approach, distance,
    ensureSynced, stand, reading, bindHlKeyNav, isClosed, isSeatedOrBed,
  } = ctx;

  function kitchenPanel(rec) {
    town.face(rec.obj.position.x, rec.obj.position.z);
    town.act('work', 0.6);
    if (rec.e.id === 'kitchen_fridge') return game.homesteadUI.openPantry();
    return game.homesteadUI.openKitchen(game.homesteadWorld.contextFor(rec));
  }

  function labelFor(rec) {
    const id = rec.e.id;
    if (SEATS[id]) return '坐一会儿';
    if (LAMPS.has(id)) return `${rec.e.lightOn === false ? '打开' : '关闭'}小灯`;
    if ((id === 'photo_frame' || id === 'easel') && ctx.hasPrint?.(rec)) return '放大画框里的照片';
    if (PROP_LABELS[id]) return PROP_LABELS[id];
    if (DECO[id]?.act) return DECO[id].act.label;
    return '取一本书 · 阅读';
  }

  function activateProp(rec) {
    const id = rec.e.id;
    if (id === 'kitchen_stove' || id === 'kitchen_fridge' || id === 'kitchen_island') { kitchenPanel(rec); return true; }
    if (id === 'flower_vase') {
      const curIdx = VASE_FLOWERS.findIndex((f) => f.id === (rec.e.flower || 'rose'));
      const next = VASE_FLOWERS[(curIdx + 1) % VASE_FLOWERS.length];
      rec.e.flower = next.id;
      applyDecorVariant(rec.obj._furnitureShape ? rec.obj._furnitureShape.model : rec.obj, rec.e);
      town.renderOptimizer?.invalidateDecor();
      save();
      audio.sfx('sparkle');
      town.face(rec.obj.position.x, rec.obj.position.z);
      town.act('carry', 0.5);
      ui.toast(`玻璃插花瓶换上了「${next.name}」`);
      return true;
    }
    if (id === 'photo_frame' || id === 'easel') {
      const curIdx = photoThemeIndex(rec.e.photo);
      const next = PHOTO_THEMES[(curIdx + 1) % PHOTO_THEMES.length];
      rec.e.photo = next.id;
      applyDecorVariant(rec.obj._furnitureShape ? rec.obj._furnitureShape.model : rec.obj, rec.e);
      town.renderOptimizer?.invalidateDecor();
      save();
      audio.sfx('tab');
      town.face(rec.obj.position.x, rec.obj.position.z);
      town.act('cheer', 0.6);
      ui.toast(`画框切换为「${next.name}」风景`);
      return true;
    }
    const simple = SIMPLE_PROP_ACTIONS[id];
    if (simple) {
      town.face(rec.obj.position.x, rec.obj.position.z);
      town.act(simple.anim, simple.dur);
      if (simple.sfx) audio.sfx(simple.sfx);
      ui.toast(simple.toast);
      return true;
    }
    if (id === 'piano') { stand(); town.face(rec.obj.position.x, rec.obj.position.z); return !!openPiano(game, rec, () => present(rec)); }
    if (id === 'vanity') { town.face(rec.obj.position.x, rec.obj.position.z); game.openWardrobe('closet'); return true; }
    if (id === 'wardrobe') { town.face(rec.obj.position.x, rec.obj.position.z); game.openWardrobe('closet'); ui.toast('衣柜打开了，挑一套今天的穿搭吧'); return true; }
    if (READERS.has(id)) { reading(rec); return true; }
    const act = DECO[id]?.act;
    if (act) {
      town.face(rec.obj.position.x, rec.obj.position.z); town.act(act.anim || 'cheer', 0.8);
      if (rec.obj.userData.lift !== undefined) rec.obj.userData.lift = 1; // 热气球：拉一下彩带会升高一点
      audio.sfx(act.sfx || 'tab');
      pulse(rec.obj);
      if (act.fn) return ACT_SYSTEMS[act.fn]?.(rec) !== false;
      const lines = act.toasts || [act.toast];
      ui.toast(lines[Math.floor(Math.random() * lines.length)] || DECO[id].name);
      return true;
    }
    return false;
  }
  // 家具数据里 act.fn 的名字 → 真正打开的系统界面；家具表只写名字，不写逻辑。
  const ACT_SYSTEMS = {
    kitchen: (rec) => kitchenPanel(rec),
    pantry: () => game.homesteadUI.openPantry(),
    mail: () => ui.mailPanel(),
    wardrobe: () => game.openWardrobe('closet'),
  };

  function pickAt(cx, cy, p) {
    ensureSynced();
    if (!available() || isSeatedOrBed()) return null;
    const rc = app.ray(cx, cy, town.camera);
    let bestRecord = null, bestPoint = null, bestScore = Infinity;
    for (const record of records.values()) {
      const rec = record.rec;
      if (!present(rec) || !sameFloor(rec)) continue;
      const pts = points(rec);
      if (!pts.length) continue;
      const pos = rec.obj.position;
      const [rawW, rawD] = DECO[rec.e.id]?.size || [1, 1];
      const maxR = Math.max(1.5, Math.hypot(rawW, rawD) * 0.65);
      let d = p ? Math.hypot(pos.x - p.x, pos.z - p.z) : Infinity;
      for (const pt of pts) if (p) d = Math.min(d, Math.hypot(pt.x - p.x, pt.z - p.z));
      rec.obj.updateMatrixWorld(true);
      const meshHit = rc.intersectObject(rec.obj, true)[0];
      if (meshHit) d = Math.min(d, 0.15 + meshHit.distance * 0.01);
      if (d < maxR && d < bestScore) {
        const near = approach(rec) || pts.slice().sort((a, b) => distance(a, town.pos) - distance(b, town.pos))[0];
        if (near) { bestScore = d; bestRecord = record; bestPoint = near; }
      }
    }
    if (!bestRecord || !bestPoint) return null;
    Object.assign(bestRecord.it, { x: bestPoint.x, z: bestPoint.z, label: labelFor(bestRecord.rec) });
    return { it: bestRecord.it, d: bestScore };
  }

  const decorEntriesOf = decor => S[decor.pk].map(e => ({ ...e }));
  // 同一份存档的三个场地各自比较，更新存档身份后对照随之释放。
  const comparisons = new WeakMap();
  const decorZoneLabel = () => ({ house: '小屋', home: '后院', build: '海风工坊' })[town.zone] || '家园';
  const swatchName = (idx) => (SWATCH_FAMILIES.find(f => f.id === Number(idx)) || SWATCH_FAMILIES[0]).name;
  const recommendPlacement = (item) => {
    const uses = item?.uses || [];
    if (uses.includes('sleep')) return '建议靠卧室安静内墙摆放，床畔 2 格内配一盏小灯更温馨';
    if (uses.includes('cook')) return '建议与冰箱、餐边柜集中布置，正面留 1 格烹饪动线';
    if (uses.includes('tea')) return '建议搭配沙发、坐垫或地毯，围合成舒适的会客茶叙角';
    if (uses.includes('read')) return '建议靠窗或临近书架与落地灯，打造静谧阅读角';
    if (uses.includes('light')) return '建议摆在沙发、床头或书桌旁，点亮夜间氛围共鸣';
    if (uses.includes('green')) return '建议点缀在房间转角、窗边或门厅，增添自然呼吸感';
    if (item?.space === 'yard') return '建议沿庭院步道或花圃边缘错落摆放，留出赏景视野';
    return '建议留出正面 1 格互动空间，与同色系家具成组呼应';
  };

  function decorStudioPanel(opts = {}) {
    if (!opts.onBack && ui._pendingModalBack) { opts = { ...opts, ...ui._pendingModalBack }; ui._pendingModalBack = null; }
    if (!currentDecor()) { ui.toast('回到自己家里，再打开布置顾问'); return null; }
    if (currentDecor().active) { ui.toast('先退出装修模式，再看布置顾问'); return null; }
    // 顾问面板同一时间只留一个，连点两次不会叠出两份区块。
    const existingStudio = document.querySelector('.decor-studio');
    if (existingStudio) {
      const veil = existingStudio.closest('.veil');
      if (veil?._panel) veil._panel.close(true);
      else veil?.remove();
    }
    const decor = currentDecor(), source = S;
    if (!comparisons.has(source)) comparisons.set(source, new Map());
    const drafts = comparisons.get(source);
    const valid = () => S === source && !visitLocked() && currentDecor() === decor && !decor.active && !isClosed() && body.isConnected;
    let query = '', use = '', space = '', style = '', page = 0;
    let groupSeed = null, radius = 2;
    let lastOcc = null, moodId = '', modal = null;
    const body = bindHlKeyNav(h('div', { class: 'decor-studio' }));
    const section = (attr, id, title, hint, children) => h('section', { class: 'ds-block', [attr]: id },
      h('div', { class: 'ds-head' }, h('b', {}, title), hint && h('span', {}, hint)), ...children);
    const block = (id, title, hint, ...children) => section('data-ds', id, title, hint, children);
    const viewBlock = (id, title, hint, ...children) => section('data-ds-view', id, title, hint, children);
    const row = (...children) => h('div', { class: 'row' }, ...children);
    const edit = async (items, offset, operation) => {
      if (!valid() || !town.canDecorate || game.busy) return;
      const check = previewGroup(decor, items, offset, operation);
      if (!check.ok) { ui.toast(check.error); return; }
      modal.close(true);
      await game.openDecor();
      if (source !== S || currentDecor() !== decor || !decor.active) return;
      const result = applyGroup(decor, items, offset, operation);
      if (!result.ok) { ui.toast(result.error); return; }
      const bounds = DP.decorGroupBounds(items);
      const x = bounds.minX + offset.dx + bounds.width / 2, z = bounds.minZ + offset.dz + bounds.depth / 2;
      decor.panBy(x - decor.lot.cols / 2 - decor.pan.x, z - decor.lot.rows / 2 - decor.cfg.dz - decor.pan.z + 2);
      if (decor.cfg.freeBuild) decor.setBuildLevel(items[0].level || 0);
      decor.zoomBy(26 - decor.zoom);
      town.camSnap = true;
      ui.toast(operation === 'copy' ? '已从仓库复制一组，装修完成前可撤销' : '小景已移动，装修完成前可撤销');
    };
    const chip = (label, on, action) => h('button', {
      type: 'button', class: 'btn alt sm', 'data-ds-chip': label, 'aria-pressed': String(on),
      onclick: () => { audio.sfx('tab'); page = 0; action(); render(); },
    }, label);
    const take = async id => {
      if (!valid() || !town.canDecorate || game.busy) return;
      modal.close(true);
      await game.openDecor();
      if (S !== source || !decor.active || currentDecor() !== decor) return;
      ui.setDecorTab('furn');
      ui.decorCategory = 'all';
      ui.decorSearch = DECO[id].name;
      if (ui.decorSearchInput) ui.decorSearchInput.value = ui.decorSearch;
      decor.select(id);
      ui.refreshDecor();
    };
    const jump = selector => {
      const next = body.querySelector(selector);
      if (next) body.scrollTop += next.getBoundingClientRect().top - body.getBoundingClientRect().top - 54;
    };
    const render = () => {
      const entries = S[decor.pk], decorStudioBefore = drafts.get(decor.pk);
      const placedCounts = new Map();
      for (const e of entries) placedCounts.set(e.id, (placedCounts.get(e.id) || 0) + 1);
      const search = DP.decorSearch({ q: query, use, space, style });
      const pages = Math.max(1, Math.ceil(search.total / 9));
      page = Math.min(page, pages - 1);
      const browse = step => { page += step; render(); jump('[data-ds-results]'); };
      const rooms = DP.roomFunction(entries);
      const roomsOk = rooms.filter(r => r.ok).length;
      const group = groupSeed ? DP.decorGroupFrom(entries, groupSeed, { radius }) : null;
      const diff = decorStudioBefore ? DP.decorPlanDiff(decorStudioBefore, entries) : null;
      const swatchable = (currentDecor()?.entries || []).filter(rec => SWATCHABLE_IDS.has(rec.e.id));
      const swatchCounts = new Map();
      for (const rec of swatchable) {
        const sid = Number(rec.e.swatch) || 0;
        swatchCounts.set(sid, (swatchCounts.get(sid) || 0) + 1);
      }
      const commissions = ['nuo', 'he', 'xu', 'man'].map(id => DP.decorCommissionFor(id, entries));
      const commissionsOk = commissions.filter(c => c.done).length;
      const overhead = DP.decorOverhead(entries, { cols: 10, rows: 8 });
      const lifeChain = DP.decorLifeChain(entries);
      const mood = DP.roomMoodFor(entries);
      const previewMood = DP.ROOM_MOODS.find(item => item.id === (moodId || mood.id)) || DP.ROOM_MOODS[0];
      const sheet = DP.houseWorkSheet(entries, S[decor.fk]);
      const spaceName = (id) => ({ indoor: '室内', both: '通用', yard: '庭院', build: '工坊岛' })[id] || id;
      const scroll = body.scrollTop;
      const activeEl = body.contains?.(document.activeElement) ? document.activeElement : null;
      const hadSearchFocus = activeEl?.hasAttribute?.('data-ds-q');
      const dsAttr = !hadSearchFocus && activeEl?.attributes && [...activeEl.attributes].find(a => a.name.startsWith('data-ds-'));
      const dsFocusSel = dsAttr ? (dsAttr.value ? `[${dsAttr.name}="${dsAttr.value}"]` : `[${dsAttr.name}]`) : '';
      const selStart = hadSearchFocus ? activeEl.selectionStart : null, selEnd = hadSearchFocus ? activeEl.selectionEnd : null;
      body.replaceChildren(
        h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap' } },
          h('h2', { style: { margin: '0' } }, `布置顾问 · ${decorZoneLabel()}`),
          town.canDecorate && ui.game?.openDecor && h('button', {
            type: 'button', class: 'btn sm', 'data-ds-open-decor': '',
            onclick: () => { audio.sfx('click'); modal?.close(true); ui.game.openDecor(); },
          }, '进入装修模式')),
        h('p', { class: 'ds-intro' }, `已摆 ${entries.length} 件 · 房间 ${roomsOk}/${rooms.length} · 委托 ${commissionsOk}/${commissions.length} · 生活 ${lifeChain.done}/3 步`),
        h('nav', { class: 'ds-nav', 'aria-label': '布置工具' },
          [['家具', 'search'], ['成组', 'group'], ['换色', 'swatch'], ['房间', 'rooms'], ['对照', 'plan'], ['委托', 'commission'], ['平面图', 'overhead'], ['作品', 'sheet']].map(([label, id]) =>
            h('button', { class: 'btn sm alt', 'data-ds-jump': id, onclick: () => jump(`[data-ds="${id}"], [data-ds-view="${id}"]`) }, label))),
        block('search', '找家具', `${search.total} 件`,
          h('input', {
            type: 'search', 'data-ds-q': '', value: query, placeholder: '按名称找，例如 灯 / 地毯 / 柜',
            style: { width: '100%', padding: '.34rem .58rem', borderRadius: '10px', border: '1.5px solid rgba(188,142,110,.38)', background: '#fffdfa', marginBottom: '.28rem' },
            oninput: (event) => { query = event.target.value; page = 0; if (!event.isComposing) render(); },
            onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); body.querySelector?.('[data-ds="search"] button:not(:disabled)')?.focus?.({ preventScroll: true }); } },
          }),
          row(h('span', { class: 'fine' }, '用途'), ...DP.DECOR_USES.map(entry => chip(entry.name, use === entry.id, () => { use = use === entry.id ? '' : entry.id; }))),
          row(h('span', { class: 'fine' }, '空间'), ...['indoor', 'both', 'yard', 'build'].map(id => chip(spaceName(id), space === id, () => { space = space === id ? '' : id; }))),
          row(h('span', { class: 'fine' }, '风格'), ...['典雅', '甜美', '清新', '帅气', '百搭'].map(id => chip(id, style === id, () => { style = style === id ? '' : id; }))),
          h('div', { class: 'ds-pages' },
            h('b', { 'data-ds-line': '' }, search.line),
            pages > 1 && h('button', { class: 'btn alt sm', disabled: !page, 'data-ds-prev': '', onclick: () => browse(-1) }, '上一页'),
            pages > 1 && h('span', {}, `${page + 1}/${pages}`),
            pages > 1 && h('button', { class: 'btn alt sm', disabled: page >= pages - 1, 'data-ds-next': '', onclick: () => browse(1) }, '下一页')),
          h('div', { class: 'ds-results', 'data-ds-results': '' }, search.rows.slice(page * 9, page * 9 + 9).map(item => {
            const placed = placedCounts.get(item.id) || 0;
            const def = DECO[item.id], stock = S.decor[item.id] || 0;
            const across = decor.cfg.freeBuild ? !decor.fitsZone(item)
              : item.space === 'build' || item.space !== 'both' && (item.space === 'indoor') !== (decor.cfg.key === 'house');
            const needsOrigin = !LOCAL_PLAY && def.only && !stock;
            const action = across ? (item.space === 'build' ? '去工坊岛布置' : item.space === 'indoor' ? '在小屋布置' : '在后院布置')
              : needsOrigin ? '收藏后可摆放' : LOCAL_PLAY ? '试玩摆放' : stock ? '取用库存 ×' + stock : '选用 · ' + def.price + ' 噗灵';
            return h('article', { class: 'ds-product', 'data-ds-item': item.id, title: recommendPlacement(item) },
              h('img', { src: decorIcon(item.id), alt: '' }),
              h('div', {}, h('b', {}, item.name), h('p', {}, `${spaceName(item.space)} · ${item.style} · ${item.size.join('×')}${placed ? ' · 已摆 ' + placed : ''}`)),
              h('button', { class: 'btn sm alt', disabled: across || needsOrigin || !town.canDecorate,
                'data-ds-pick': item.id, onclick: () => take(item.id) }, action));
          }))),
        block('group', '小景成组', group ? group.line : '选一件家具当中心',
          h('div', { class: 'ds-centers' },
            entries.slice(0, 10).map(e => chip((DECO[e.id]?.name || e.id) + ' · ' + (e.gx + 1) + ',' + (e.gz + 1), groupSeed === e,
              () => { groupSeed = groupSeed === e ? null : e; })),
            entries.length > 10 && h('select', { 'aria-label': '选择任一家具作为中心', 'data-ds-center': '',
              onchange: e => { groupSeed = entries[Number(e.target.value)] || null; render(); } },
            h('option', { value: -1 }, '全部家具…'), entries.map((e, i) => h('option', { value: i, selected: groupSeed === e },
              (DECO[e.id]?.name || e.id) + ' · ' + (e.gx + 1) + ',' + (e.gz + 1) + (e.level ? ' · ' + (e.level + 1) + ' 层' : '')))),
            entries.length === 0 && h('span', { class: 'fine' }, '放下第一件家具，就能用它做中心。')),
          row(h('span', { class: 'fine' }, '同层半径'), ...[0, 1, 2, 3].map(n => chip(n ? n + ' 格' : '原位', radius === n, () => { radius = n; }))),
          group?.bounds && groupEditor(decor, group, edit)),
        block('swatch', '色系切换', `${swatchable.length} 件可换色`,
          swatchable.length ? h('p', { class: 'fine' }, '色系共鸣分布：' + SWATCH_FAMILIES.filter(f => swatchCounts.get(f.id)).map(f => `${f.name} ×${swatchCounts.get(f.id)}`).join(' · ')) : null,
          swatchable.length ? h('div', { class: 'ds-list', style: { display: 'grid', gap: '.38rem' } },
            ...swatchable.slice(0, 8).map(rec => {
              const curSwatch = Number(rec.e.swatch) || 0;
              const furnName = DECO[rec.e.id]?.name || rec.e.id;
              return h('div', {
                class: 'ds-item bento-tile', 'data-ds-swatch-row': rec.e.id,
                style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '.45rem', padding: '.38rem .52rem', borderRadius: '12px', background: '#fffdfa', border: '1px solid rgba(214,174,142,.3)' },
              },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '.42rem', minWidth: '0' } },
                  h('img', { src: decorIcon(rec.e.id), alt: '', style: { width: '34px', height: '34px', objectFit: 'contain', borderRadius: '8px', background: 'rgba(255,246,236,.92)', padding: '2px', flexShrink: '0' } }),
                  h('div', { style: { minWidth: '0' } },
                    h('b', { style: { display: 'block', fontSize: '.76rem', color: '#4a3228' } }, furnName),
                    h('span', { class: 'fine', style: { display: 'block' } }, `当前：${swatchName(curSwatch)}`))),
                row(...SWATCH_FAMILIES.map(family => {
                  const active = curSwatch === family.id;
                  return h('button', {
                    type: 'button', class: 'ds-swatch', 'data-ds-swatch': `${rec.e.id}:${family.id}`,
                    title: `${furnName} · 切换为「${family.name}」配色`,
                    'aria-label': `${furnName} 换成${family.name}`, 'aria-pressed': String(active),
                    style: {
                      width: '1.9rem', height: '1.9rem', minWidth: '30px', minHeight: '30px', borderRadius: '50%', background: family.color,
                      border: active ? '.15rem solid #5d4037' : '.12rem solid rgba(140,108,82,.38)',
                      boxShadow: active ? '0 0 0 .12rem rgba(255,248,239,.95), 0 .1rem .26rem rgba(93,64,55,.28)' : '0 2px 4px rgba(93,64,55,.12)',
                      fontSize: '.72rem', fontWeight: '800', color: '#4a3228', lineHeight: '1', padding: '0',
                    },
                    onclick: e => { if (!valid() || !body.contains(e.currentTarget)) return; decorStudioSwatch(rec, family.id); render(); },
                  }, active ? '✓' : '');
                })));
            })) : h('p', { class: 'fine' }, '这一区还没有可换色的家具（沙发、床、椅、地毯、餐桌等）。')),
        block('rooms', '房间功能', `已成型 ${roomsOk}/${rooms.length} · 厨房 / 茶角 / 卧室 / 阅读角`,
          h('div', { class: 'ds-list', 'data-ds-rooms': '' }, ...rooms.map(room => h('p', { class: room.ok ? 'ds-ok' : '' },
            `${room.name}：${room.count} 件，便利 ${room.comfort}/3 —— ${room.note}（${'★'.repeat(room.comfort)}${'☆'.repeat(Math.max(0, 3 - room.comfort))}）`)))),
        block('plan', '方案比较', decorStudioBefore ? '已存一份对照' : '还没存对照',
          row(
            h('button', { type: 'button', class: 'btn alt sm', 'data-ds-save': '', onclick: () => { audio.sfx('click'); drafts.set(decor.pk, decorEntriesOf(decor)); ui.toast('已把现在这版存成对照'); render(); } }, '存为对照'),
            h('button', { type: 'button', class: 'btn alt sm', 'data-ds-clear': '', disabled: !decorStudioBefore, onclick: () => { audio.sfx('tab'); drafts.delete(decor.pk); render(); } }, '清掉对照')),
          diff ? h('div', { class: 'ds-list', 'data-ds-diff': '' },
            h('p', {}, diff.line),
            ...diff.added.slice(0, 6).map(item => h('p', { class: 'fine' }, `＋ ${item.name || item.id}`)),
            ...diff.removed.slice(0, 6).map(item => h('p', { class: 'fine' }, `－ ${item.name || item.id}`)),
            ...diff.moved.slice(0, 6).map(item => h('p', { class: 'fine' }, `↔ ${item.name || item.id}：${item.from} → ${item.to}`))) : null),
        block('commission', '居民装修委托', `已达成 ${commissionsOk}/${commissions.length} · 一句反馈，不发奖励`,
          h('div', { class: 'ds-list', 'data-ds-commissions': '' }, ...commissions.map(item => h('p', { class: item.done ? 'ds-ok' : '' },
            `${item.name} · ${item.theme}：${item.line}`)))),
        viewBlock('overhead', '俯视格点', '10×8 格 · 点格子查遮挡',
          h('pre', {
            class: 'ds-overhead', 'data-ds-overhead': '',
            style: { margin: '.2rem 0', padding: '.4rem .5rem', borderRadius: '.5rem', background: '#fffdf8', border: '1px solid rgba(140,108,82,.22)', fontSize: '.72rem', lineHeight: '1.05', letterSpacing: '.18em', overflowX: 'auto' },
          }, overhead.line),
          h('div', { class: 'ds-grid', 'data-ds-grid': '', style: { display: 'grid', gridTemplateColumns: `repeat(${overhead.cols}, 1fr)`, gap: '.18rem', maxWidth: '17rem' } },
            ...Array.from({ length: overhead.rows * overhead.cols }, (_, index) => {
              const gx = index % overhead.cols, gz = Math.floor(index / overhead.cols);
              return h('button', {
                type: 'button', class: 'ds-cell', 'data-ds-cell': `${gx},${gz}`,
                style: { aspectRatio: '1', padding: '0', borderRadius: '.22rem', border: '1px solid rgba(140,108,82,.22)', background: overhead.lines[gz][gx] === '.' ? '#fbf6ee' : '#f5d9e3', fontSize: '.58rem', lineHeight: '1', color: '#5d4037' },
                onclick: () => { audio.sfx('tab'); lastOcc = DP.decorOcclusion(entries, gx, gz); ui.toast(lastOcc.line); render(); },
              }, overhead.lines[gz][gx] === '.' ? '' : overhead.lines[gz][gx]);
            })),
          h('p', { class: 'fine', 'data-ds-occlusion': '' }, lastOcc ? lastOcc.line : '点任意一格，看这一格有没有被大件挡住。'),
        ),
        viewBlock('life', '生活行为链', `${lifeChain.done}/3 步`,
          h('div', { class: 'ds-list', 'data-ds-life': '' },
            ...lifeChain.steps.map(step => h('p', {}, `${step.ok ? '✓' : '○'} ${step.text}`))),
          h('p', { class: 'fine', 'data-ds-life-line': '' }, lifeChain.line),
          h('p', { class: 'fine' }, lifeChain.note),
        ),
        viewBlock('mood', '氛围预设', `当前：${mood.name}`,
          row(...DP.ROOM_MOODS.map(item => h('button', {
            type: 'button', class: 'btn alt sm', 'data-ds-mood': item.id,
            'aria-pressed': String(previewMood.id === item.id),
            style: previewMood.id === item.id ? { background: '#6d4c3d', color: '#fff8ef' } : {},
            onclick: () => {
              moodId = item.id;
              audio.sfx(DP.roomMoodStyle(item.id).sfx);
              ui.toast(`预览「${item.name}」：${item.hint}`);
              render();
            },
          }, item.name))),
          h('div', {
            class: 'ds-mood-preview', 'data-ds-mood-preview': previewMood.id,
            style: { marginTop: '.3rem', padding: '.5rem .6rem', borderRadius: '.6rem', background: `linear-gradient(135deg, ${previewMood.rim}, #fffaf0)`, border: '1px solid rgba(140,108,82,.22)', fontSize: '.74rem', color: '#5d4037' },
          }, `${previewMood.name} · 主光 ${previewMood.key} · 环境光 ${previewMood.hemi} · 声音 ${previewMood.sfx} · ${previewMood.hint}`),
          h('p', { class: 'fine', 'data-ds-mood-line': '' }, `${mood.line}（灯 ${mood.lights} · 植物 ${mood.plants} · 厨房 ${mood.kitchen}）`),
        ),
        viewBlock('sheet', '整屋作品表', `${entries.length} 件家具`,
          h('pre', {
            class: 'ds-overhead', 'data-ds-sheet': '',
            style: { margin: '.2rem 0', padding: '.4rem .5rem', borderRadius: '.5rem', background: '#fffdf8', border: '1px solid rgba(140,108,82,.22)', fontSize: '.66rem', lineHeight: '1.05', letterSpacing: '.16em', overflowX: 'auto' },
          }, sheet.thumbnail.join('\n')),
          h('div', { class: 'ds-list', 'data-ds-sheet-items': '' },
            ...sheet.items.slice(0, 10).map(item => h('p', {}, `${item.name} ×${item.count}`))),
          h('p', { class: 'fine', 'data-ds-sheet-line': '' }, `${sheet.title} · ${sheet.line}`),
          h('p', { class: 'fine', 'data-ds-sheet-photo': '' }, sheet.photoSlot),
          h('p', { class: 'fine' }, sheet.note),
        ),
      );
      body.scrollTop = scroll;
      if (dsFocusSel) {
        const nextBtn = body.querySelector?.(dsFocusSel);
        ((nextBtn && !nextBtn.disabled ? nextBtn : null) || (dsFocusSel === '[data-ds-clear]' ? body.querySelector?.('[data-ds-save]') : null))?.focus?.({ preventScroll: true });
      }
      if (hadSearchFocus) {
        const searchEl = body.querySelector('[data-ds-q]');
        if (searchEl) {
          searchEl.focus({ preventScroll: true });
          if (selStart !== null) { try { searchEl.setSelectionRange(selStart, selEnd); } catch {} }
        }
      }
    };
    render();
    modal = ui.modal(body, {
      ribbon: '布置与装修', cls: 'live-modal decor-studio-modal', onBack: opts?.onBack, backLabel: opts?.backLabel,
      onEscape: () => {
        if (query || use || space || style) { audio.sfx('tab'); query = ''; use = ''; space = ''; style = ''; render(); body.querySelector?.('[data-ds-q]')?.focus?.({ preventScroll: true }); return true; }
        return false;
      },
    });
    return modal;
  }

  // 换色只写既有 swatch 字段；写法和装修模式的「换色」一致，但不进撤销栈（面板不在装修事务里）。
  function decorStudioSwatch(rec, swatchId) {
    const decor = currentDecor();
    if (!decor || decor.active || visitLocked()) { ui.toast('装修模式下请在选中的家具上直接换色'); return false; }
    if (!SWATCH_FAMILIES.some(family => family.id === swatchId)) return false;
    if (!S[decor.pk]?.includes(rec.e)) { ui.toast('这件家具已经刷新，重新打开面板再试'); return false; }
    const prevSwatch = Number(rec.e.swatch) || 0;
    audio.sfx('tab');
    if (swatchId === 0) delete rec.e.swatch; else rec.e.swatch = swatchId;
    const target = rec.obj._furnitureShape ? rec.obj._furnitureShape.model : rec.obj;
    if (typeof rec.obj.userData?.applyVariant === 'function') rec.obj.userData.applyVariant(rec.e);
    else applyDecorVariant(target, rec.e);
    town.renderOptimizer?.invalidateDecor();
    save();
    bus.emit('decorChanged');
    ui.toast(`换成「${swatchName(swatchId)}」配色${prevSwatch === swatchId ? '（当前配色）' : ''}`);
    return true;
  }

  const studioButton = h('button', {
    type: 'button', class: 'decor-studio-btn', 'data-decor-studio': '',
    'aria-label': '布置顾问：找家具、成组、换色、房间功能、方案对照、居民委托',
    onclick: () => { audio.sfx('click'); decorStudioPanel(); },
  }, '布置顾问');
  ui.hud.append(studioButton);
  const refreshStudioButton = () => {
    const show = ['house', 'home', 'build'].includes(town.zone) && !town.modal && !isClosed() && !town.photoOn && !currentDecor()?.active;
    studioButton.classList.toggle('hide', !show);
  };
  refreshStudioButton();
  off.push(bus.on('zoneChanged', refreshStudioButton), bus.on('decorMode', refreshStudioButton), bus.on('stateReplaced', refreshStudioButton));

  return {
    labelFor,
    activateProp,
    pickAt,
    decorStudioPanel,
    decorStudioSwatch,
    dispose() {
      studioButton.remove();
    },
  };
}
