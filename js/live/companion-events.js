// 诺诺伊共同日常：独立于原亲密度和礼物，只把真实行动保存为可重看的回忆。
import { THREE } from '../core/kit.js';
import { S, bus, save, addCoins } from '../core/state.js';
import { gameDayNo, gameDate } from '../core/gametime.js';
import { h } from '../core/util.js';
import { npcIco } from '../core/icons.js';
import { svg } from '../ui/components/svg.js';
import { panelArt } from '../ui/components/panel-art.js';
import { sceneHead, faceSay, heartBar } from '../ui/components/scene-page.js';
import { DECO } from '../data.js';
import { RECIPE } from '../shared/homestead.js';
import { visitors, VISITORS, LOVE_MAX } from './visitors.js';
import { canMeet, guideToPerson } from './story-meetups.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import * as HL from '../shared/home-life-slices.js';

const dishLabel = (key) => { const id = String(key || '').split(':')[0]; return RECIPE[id]?.name || id; };

const TEA = { x: 1001.75, z: 3.65, zone: 'nhome' };
const LIGHTS = new Set(['n_lamp', 'floorlamp', 'lamp']);
const SEATS = new Set(['chair', 'bench', 'n_bean', 'sofa']);
export const COMPANION_EVENTS = [
  { id: 'tea', name: '两杯慢慢凉的茶', love: 2, coins: 40,
    hint: '晚上诺诺伊在家时，走到她家东南角茶桌的左侧，一起把茶端好。',
    intro: ['诺诺伊：总是站在门口聊天，连茶都顾不上喝。今晚来家里坐一会儿吧。', '暖暖：那我来端杯子。桌边留给你的位置，也要留给休息的自己。'],
    end: ['暖暖把两杯茶放在桌边，往旁边挪了挪小碟子。', '诺诺伊：修东西的时候，总觉得再多做一点就好了。茶凉了才发现，天已经黑了。', '暖暖：那今天先把这杯喝完。明天的事，我们明天再做。', '诺诺伊笑了笑：好。这次不急着站起来了。'],
    memory: '茶桌边空着的位置，被两杯热茶和一段不着急的谈话填满了。她记住了先休息一会儿，我记住了她放松时的笑。' },
  { id: 'corner', name: '给灯光留一个位置', love: 5, after: 'tea', coins: 80,
    hint: '接下约定后，在暖暖自己的小屋里摆一盏灯和一张座椅，相距不超过4格。退出装修确认布置，再回诺诺伊身边分享。',
    intro: ['诺诺伊：你的小屋里，有没有一处只留给自己坐一会儿的角落？我想和你一起想个摆法。', '暖暖：一盏柔和的灯，再加一张舒服的椅子。我们不用把每一个空隙都填满。', '诺诺伊：就这么说定了。你来摆位置，我来记下这份小设计。摆好后一定告诉我。'],
    end: ['暖暖把灯和座椅的位置画给诺诺伊看。', '诺诺伊：灯光从旁边落下来，坐着看书的时候就不会挡住字了。你把通道也留出来了！', '暖暖：椅子旁还留了一点空位。下次一起坐的时候，可以再添一张。', '诺诺伊：那这一角就有我们两个人的主意了。'],
    memory: '我们商量着给暖暖的小屋留下一盏灯、一张座椅。布置不再只是把东西摆满，也是在给相聚留位置。' },
  { id: 'photo', name: '今天也请站在我身边', love: 8, after: 'corner', coins: 120,
    hint: '用自拍或固定支架，把暖暖和诺诺伊的头部、身体一起拍进画面。两人须在同一区域、相距6米内，不能被家具挡住；拍好后再和她分享。',
    intro: ['诺诺伊：以前照片里总是修好的东西，轮到我站进去，就不知道手该放哪里。', '暖暖：站在我旁边就好。不用摆出很厉害的样子，今天的我们就值得留念。'],
    end: ['暖暖把刚拍好的合照递给诺诺伊。', '诺诺伊：原来我笑起来是这个样子。你也在旁边，感觉就没有那么紧张了。', '暖暖：以后再翻到这张照片，就能想起今天。', '诺诺伊：嗯。下次轮到我提醒你——也要站进自己的回忆里。'],
    memory: '我们终于一起站进了照片。她没再只看镜头里的工具与作品，也看见了今天的自己和陪在身边的人。' },
];
const definition = (id) => COMPANION_EVENTS.find((event) => event.id === id);
const integer = (n) => Number.isSafeInteger(n) && n >= 0;
function state() {
  if (!S.live.companion || typeof S.live.companion !== 'object' || Array.isArray(S.live.companion)) S.live.companion = { version: 1, events: {} };
  const c = S.live.companion;
  if (!c.events || typeof c.events !== 'object' || Array.isArray(c.events)) c.events = {};
  c.version = 1;
  for (const [id, record] of Object.entries(c.events)) {
    if (!definition(id) || !record || !['active', 'done'].includes(record.status) || !integer(record.startedDay)) { delete c.events[id]; continue; }
    if (record.status === 'done' && !integer(record.doneDay)) record.doneDay = record.startedDay;
    if (id === 'corner') record.placed = (Array.isArray(record.placed) ? record.placed : []).filter(p => p && DECO[p.id] && integer(p.gx) && integer(p.gz) && integer(p.rot) && p.rot < 4).slice(-16);
    if (id === 'photo' && !integer(record.shot)) delete record.shot;
  }
  return c;
}
const nearNonoy = (game, radius = 5) => {
  const n = visitors.nonoy?.def, t = game.town;
  return !!n && t.zone === (n.zone || 'town') && Math.hypot(t.pos.x - n.x, t.pos.z - n.z) < radius;
};
const atTea = (game) => {
  const t = game.town, n = visitors.nonoy?.def;
  return t.zone === TEA.zone && n?.zone === TEA.zone && Math.hypot(t.pos.x - TEA.x, t.pos.z - TEA.z) < 1.8;
};
function guideToTea(game) {
  if (!canMeet(game)) { game.ui.toast('回到自己的小镇再去吧。'); return false; }
  game.ui._tempGuide = { source: S, track: S.settings.track, manual: true, where: '诺诺伊家的茶桌', zone: TEA.zone, x: TEA.x, z: TEA.z, radius: 1.6, reach: .45 };
  game.ui.toast('点路标去茶桌，到了再开始。');
  return true;
}
// 还差一步时，按钮直接带玩家过去，而不是一颗按不动的灰按钮。返回 null 表示人已经到位。
function wayThere(game, id, record) {
  const her = () => ({ label: '带我去找她', go: () => guideToPerson(game, { id: 'nonoy', name: '诺诺伊' }, visitors.nonoy?.def) });
  if (!record) return nearNonoy(game) ? null : her();
  if (id === 'tea') {
    if (atTea(game)) return null;
    if (visitors.nonoy?.def?.zone !== TEA.zone) return { label: '晚上她在家时再来' };
    return { label: '带我去茶桌', go: () => guideToTea(game) };
  }
  if (id === 'corner') {
    if (!cornerPair()) return { label: '去屋里布置', go: async () => { await game.travel('house'); game.openDecor(); return true; } };
    return nearNonoy(game) ? null : her();
  }
  if (record.shot) return nearNonoy(game) ? null : her();
  if (!S.live.photo?.camera) return { label: '先找莱拉买相机', go: () => guideToPerson(game, { id: 'laila', name: '莱拉' }, VISITORS.laila) };
  if (!nearNonoy(game, 6)) return her();
  return game.openCamera ? { label: '打开相机合影', go: () => { game.openCamera(); return true; } } : { label: '拍一张合影再回来' };
}
function cornerPair() {
  const placed = state().events.corner?.placed || [];
  const actual = placed.filter(p => (S.placedIn || []).some(e => e.id === p.id && e.gx === p.gx && e.gz === p.gz && e.rot === p.rot));
  return actual.find(a => LIGHTS.has(a.id) && actual.some(b => SEATS.has(b.id) && Math.hypot(a.gx - b.gx, a.gz - b.gz) <= 4));
}
function finish(game, id) {
  const c = state(), event = definition(id), record = c.events[id];
  if (!event || record?.status !== 'active' || !companion.ready(game, id)) return false;
  // 先记完成再发一次性奖励，避免重开对话或同步事件回入时重复领取。
  record.status = 'done'; record.doneDay = gameDayNo(); save();
  addCoins(event.coins, 'companion'); bus.emit('companionChanged');
  game.ui.toast(`收下回忆「${event.name}」 · +${event.coins} 噗灵`, { kind: 'live-reward' });
  return true;
}
function conversation(game, event, lines, onDone) {
  let index = 0, dialog;
  const body = h('div', { class: 'cn companion-dialog' });
  const render = () => {
    const hadFocus = body.contains?.(globalThis.document?.activeElement);
    body.replaceChildren(
      h('div', { class: 'row cn-act bento-stat-bar' },
        h('h2', {}, `📷 ${event.name}`),
        h('span', { class: 'cn-tag bento-tile' }, `拍立得纪事 · 第 ${index + 1}/${lines.length} 幕`)),
      h('p', { class: 'cn-tag bento-stat-bar' }, '同人原创 · 诺诺伊的共同日常'),
      h('p', { class: 'say companion-say bento-row-card' }, lines[index]),
      h('div', { class: 'row cn-act bento-stat-bar' },
        h('span', { class: 'companion-step-num' }, `${index + 1} / ${lines.length}`),
        h('button', { type: 'button', class: 'btn gold bento-tile', 'data-companion-next': '', onclick: () => {
          audio.init(); audio.sfx('click');
          if (index + 1 < lines.length) { index++; render(); }
          else { dialog.close(true); onDone?.(); }
        } }, index + 1 < lines.length ? '继续听' : onDone ? '记住这一刻' : '合上回忆')));
    if (hadFocus) body.querySelector?.('[data-companion-next]')?.focus?.({ preventScroll: true });
  };
  render(); dialog = game.ui.modal(body, { ribbon: '共同日常', cls: 'live-modal' }); return dialog;
}
// ——— 居家生活切片：共同事件的三段准备与状态行 ———
const life = () => {
  if (!S.live.homeLife || S.live.homeLife.v !== HL.HOME_LIFE_VERSION) S.live.homeLife = HL.normalizeHomeLife(S.live.homeLife);
  return S.live.homeLife;
};
const saveLife = () => { save(); bus.emit('companionChanged'); };
const dayText = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const seasonNow = () => {
  const m = new Date().getMonth() + 1;
  return m <= 2 || m === 12 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn';
};
function prepDialog(game, title, blocks, confirmLabel, onConfirm) {
  return new Promise((resolve) => {
    let confirmed = false;
    const body = h('div', { class: 'cn companion-dialog', onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.target?.tagName === 'INPUT') return;
      const grp = e.target?.closest?.('.hl-row, .row');
      if (!grp) return;
      const btns = [...(grp.querySelectorAll?.('button:not(:disabled)') || [])];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true }); audio.sfx('tab');
    } }, h('h2', { class: 'bento-stat-bar' }, title), ...blocks,
      h('div', { class: 'row cn-act bento-stat-bar' },
        h('button', {
          type: 'button', class: 'btn gold bento-tile', 'data-companion-prep': '', onclick: () => {
            audio.init(); audio.sfx('click');
            confirmed = true; onConfirm(); dialog.close(true); resolve(true);
          },
        }, confirmLabel)));
    const dialog = game.ui.modal(body, { ribbon: '共同日常', cls: 'live-modal', onClose: () => { if (!confirmed) resolve(false); } });
  });
}
const syncRow = (btnEl) => {
  for (const b of btnEl?.parentElement?.querySelectorAll('button') || []) {
    const on = b === btnEl;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
};
function teaPrep(game) {
  const lif = life();
  const dishes = Object.entries({ ...(S.live?.homestead?.dishes || {}), ...(S.homestead?.dishes || {}) }).filter(([, n]) => n > 0).slice(0, 6);
  const rows = [];
  rows.push(h('p', { class: 'hl-line' }, '端杯的方式'));
  rows.push(h('div', { class: 'hl-row bento-row-card' }, HL.teaPourActions().map((a) => h('button', {
    type: 'button', class: 'btn alt sm bento-tile' + (lif.tea.pour === a.id ? ' on' : ''), 'aria-pressed': String(lif.tea.pour === a.id),
    onclick: (e) => { audio.init(); audio.sfx('tab'); lif.tea.pour = a.id; syncRow(e.currentTarget); saveLife(); a.line && game.ui.toast(a.line); },
  }, a.label))));
  rows.push(h('p', { class: 'hl-line' }, '话题方向'));
  rows.push(h('div', { class: 'hl-row bento-row-card' }, HL.teaTopics().map((t) => h('button', {
    type: 'button', class: 'btn alt sm bento-tile' + (lif.tea.talk === t.id ? ' on' : ''), 'aria-pressed': String(lif.tea.talk === t.id),
    onclick: (e) => { audio.init(); audio.sfx('tab'); lif.tea.talk = t.id; syncRow(e.currentTarget); saveLife(); },
  }, t.label))));
  if (dishes.length) {
    rows.push(h('p', { class: 'hl-line' }, '带一款已经做好的点心'));
    rows.push(h('div', { class: 'hl-row bento-row-card' }, dishes.map(([key]) => h('button', {
      type: 'button', class: 'btn alt sm bento-tile' + (lif.tea.snack === key ? ' on' : ''), 'aria-pressed': String(lif.tea.snack === key),
      onclick: (e) => { audio.init(); audio.sfx('tab'); lif.tea.snack = key; syncRow(e.currentTarget); saveLife(); },
    }, dishLabel(key)))));
  }
  rows.push(h('p', { class: 'hl-line' }, HL.teaWeatherLine(false, S.clock >= 0.72 || S.clock < 0.06)));
  return prepDialog(game, '茶桌边', rows, '就这样坐下来', () => {
    lif.tea.linger = false; saveLife();
  });
}
function cornerPrep(game) {
  const lif = life();
  const pair = cornerPair();
  const names = pair ? HL.cornerNames(pair.id, (state().events.corner?.placed || []).find(p => SEATS.has(p.id))?.id, DECO) : { lamp: '灯', seat: '座椅' };
  const rows = [];
  const obsLine = h('p', { class: 'hl-line' }, HL.cornerObservation({ theme: lif.corner.theme || 'read', rot: 0, near: '' }));
  rows.push(h('p', { class: 'hl-line' }, `你摆的是${names.lamp}和${names.seat}。`));
  rows.push(h('div', { class: 'hl-flow bento-row-card' }, h('b', {}, '草图'),
    ...HL.cornerSketch(names.lamp, names.seat, 4).lines.map(line => h('p', { class: 'hl-line' }, line))));
  rows.push(h('p', { class: 'hl-line' }, '想留哪一种角落'));
  rows.push(h('div', { class: 'hl-row bento-row-card' }, HL.cornerThemes().map((t) => h('button', {
    type: 'button', class: 'btn alt sm bento-tile' + (lif.corner.theme === t.id ? ' on' : ''), 'aria-pressed': String(lif.corner.theme === t.id),
    onclick: (e) => { audio.init(); audio.sfx('tab'); lif.corner.theme = t.id; syncRow(e.currentTarget); obsLine.textContent = HL.cornerObservation({ theme: lif.corner.theme || 'read', rot: 0, near: '' }); saveLife(); game.ui.toast(t.tip); },
  }, t.label))));
  rows.push(obsLine);
  const passage = HL.cornerPassage({ gap: 1, blocked: false });
  rows.push(h('p', { class: 'hl-line' }, passage.tip));
  rows.push(h('div', { class: 'hl-row bento-row-card' },
    h('input', { class: 'hl-input', maxlength: '16', placeholder: '给这个角落起个名字', value: lif.corner.title, oninput: (e) => { lif.corner.title = e.target.value || ''; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.closest?.('.companion-dialog')?.querySelector?.('[data-companion-prep]')?.focus?.({ preventScroll: true }); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.currentTarget.value) { lif.corner.title = ''; e.currentTarget.value = ''; audio.sfx('click'); } else e.currentTarget.blur(); } } }),
    h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { audio.init(); audio.sfx('click'); lif.corner.night = true; const scene = life().light.scene; saveLife(); game.ui.toast(HL.cornerNightLine(!!scene)); } }, '用夜里的灯光分享')));
  return prepDialog(game, '给灯光留一个位置', rows, '把这份设计告诉她', () => {
    lif.corner.sketch = true;
    lif.corner.compare = HL.cornerCompare((state().events.corner?.placed || []).map(p => p.id), []);
    saveLife();
  });
}
function photoPrep(game) {
  const lif = life();
  const rows = [];
  rows.push(h('p', { class: 'hl-line' }, '拍摄前的准备'));
  rows.push(h('div', { class: 'hl-row bento-row-card' }, HL.photoPreps().map((p) => h('button', {
    type: 'button', class: 'btn alt sm bento-tile' + (lif.photo.prep === p.id ? ' on' : ''), 'aria-pressed': String(lif.photo.prep === p.id),
    onclick: (e) => { audio.init(); audio.sfx('tab'); lif.photo.prep = p.id; syncRow(e.currentTarget); saveLife(); },
  }, p.label))));
  rows.push(h('p', { class: 'hl-line' }, '她的小动作'));
  rows.push(h('div', { class: 'hl-row bento-row-card' }, HL.photoPoses().map((p) => h('button', {
    type: 'button', class: 'btn alt sm bento-tile' + (lif.photo.pose === p.id ? ' on' : ''), 'aria-pressed': String(lif.photo.pose === p.id),
    onclick: (e) => {
      audio.init(); audio.sfx('tab');
      lif.photo.pose = p.id; syncRow(e.currentTarget); saveLife(); game.ui.toast(p.line);
      const other = visitors.nonoy;
      if (other && other.ch && typeof other.ch.setPose === 'function') other.ch.setPose(p.id === 'wave' ? 'wave' : p.id === 'lookback' ? 'idle' : 'idle');
    },
  }, p.label))));
  rows.push(h('p', { class: 'hl-line' }, '画面主题'));
  rows.push(h('div', { class: 'hl-row bento-row-card' }, HL.photoThemes().map((t) => h('button', {
    type: 'button', class: 'btn alt sm bento-tile' + (lif.photo.theme === t.id ? ' on' : ''), 'aria-pressed': String(lif.photo.theme === t.id),
    onclick: (e) => { audio.init(); audio.sfx('tab'); lif.photo.theme = t.id; syncRow(e.currentTarget); saveLife(); game.ui.toast(t.tip); },
  }, t.label))));
  rows.push(h('div', { class: 'hl-row bento-row-card' }, h('button', {
    type: 'button', class: 'btn alt sm bento-tile',
    onclick: () => {
      audio.init(); audio.sfx('click');
      const n = visitors.nonoy?.def, t = game.town;
      if (!n) return;
      const dx = n.x - t.pos.x, dz = n.z - t.pos.z, len = Math.hypot(dx, dz) || 1;
      if (len > 1.2) { t.pos.set(n.x - dx / len * 0.9, t.pos.y, n.z - dz / len * 0.9); t.player.root.position.copy(t.pos); }
      game.ui.toast(HL.photoStandTool().line);
    },
  }, '请她站到我右边')));
  return prepDialog(game, '一起站进照片', rows, '把这张照片给她看', () => {
    lif.photo.detail = HL.photoDetailLine({ zone: game.town.zone, outfit: S.outfit?.dress || '' });
    const s = seasonNow();
    lif.photo.seasons = [...new Set([...(lif.photo.seasons || []), s])];
    saveLife();
  });
}

export const companion = {
  state,
  info(id) {
    const d = definition(id), record = state().events[id];
    if (!d) return null;
    const reason = (S.live.nonoy?.love || 0) < d.love ? `亲密度达到 ${d.love}` : d.after && state().events[d.after]?.status !== 'done' ? `先完成「${definition(d.after).name}」` : '';
    return { ...d, record, locked: !!reason, reason, complete: record?.status === 'done' };
  },
  start(game, id) {
    const info = this.info(id); if (!info || info.locked || info.record || !nearNonoy(game)) return false;
    state().events[id] = { status: 'active', startedDay: gameDayNo(), ...(id === 'corner' ? { placed: [] } : {}) };
    save(); bus.emit('companionChanged'); return true;
  },
  ready(game, id) {
    const record = state().events[id]; if (record?.status !== 'active') return false;
    return id === 'tea' ? atTea(game) : id === 'corner' ? !!cornerPair() && nearNonoy(game) : !!record.shot && nearNonoy(game);
  },
  complete(game, id) { return finish(game, id); },
  committed({ placements = [] } = {}) {
    const record = state().events.corner; if (record?.status !== 'active') return false;
    let changed = false;
    for (const placement of placements) {
      const e = placement.e, id = placement.id || e?.id;
      if (placement.zone !== 'house' || !e || (!LIGHTS.has(id) && !SEATS.has(id))) continue;
      if (!(S.placedIn || []).some(a => a.id === id && a.gx === e.gx && a.gz === e.gz && a.rot === e.rot)) continue;
      const p = { id, gx: e.gx, gz: e.gz, rot: e.rot };
      record.placed = record.placed.filter(a => !(a.id === id && a.gx === p.gx && a.gz === p.gz)); record.placed.push(p); record.placed = record.placed.slice(-16); changed = true;
    }
    if (changed) { save(); bus.emit('companionChanged'); }
    return changed;
  },
  photographed(game, payload = {}) {
    const record = state().events.photo, town = game.town, other = visitors.nonoy;
    if (record?.status !== 'active' || !integer(payload.shot) || payload.shot < 1 || payload.zone !== town.zone || !payload.camera?.isCamera || !other || !nearNonoy(game, 6)) return false;
    const fail = (reason) => { this.lastPhotoIssue = reason; game.ui.toast(reason + '。照片仍已正常保存'); return false; };
    const roots = [town.player.root, other.ch.root], cam = payload.camera;
    if (roots.some(root => !root.visible)) return fail('合影需要暖暖和诺诺伊一起入镜，可换自拍或固定支架');
    cam.updateMatrixWorld(true); town.scene.updateMatrixWorld(true);
    const ignored = [...roots, town.momo.root];
    const meshes = []; town.scene.traverse(o => {
      // 脚边随行的大喵可以一起入镜；它不是挡住合影的家具。
      if (!o.isMesh || ignored.some(root => {for(let p=o;p;p=p.parent)if(p===root)return true;return false;})) return;
      for(let p=o;p;p=p.parent) if(!p.visible)return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.isShaderMaterial || (m.transparent && m.opacity < 0.75) || o.name === 'season-particles') return;
      meshes.push(o);
    });
    const origin = cam.getWorldPosition(new THREE.Vector3()), ray = new THREE.Raycaster();
    for (const root of roots) for (const height of [0.9, 1.65]) {
      const target = root.localToWorld(new THREE.Vector3(0, height, 0)), ndc = target.clone().project(cam);
      if (Math.abs(ndc.x) > 0.86 || Math.abs(ndc.y) > 0.92 || ndc.z < -1 || ndc.z > 1) return fail('还有人没完整进入画面，稍微把镜头拉远一点');
      const distance = origin.distanceTo(target); ray.set(origin, target.clone().sub(origin).normalize()); ray.far = Math.max(0, distance - 0.28);
      const obstruction = ray.intersectObjects(meshes, false)[0];
      if (obstruction) { this.lastPhotoBlock = { name: obstruction.object.name, point: obstruction.point.toArray() }; return fail('有人被家具或摆件挡住了，换个开阔的角度试试'); }
    }
    this.lastPhotoIssue = '';
    if (!record.shot) { record.shot = payload.shot; save(); bus.emit('companionChanged'); game.ui.toast('这张合照里有你们两个人了，找诺诺伊一起看看吧'); }
    return true;
  },
};

export function companionPanel(game, opts = {}) {
  const backOpts = { ...opts };
  if (!backOpts.onBack && game.ui._pendingModalBack) {
    backOpts.onBack = game.ui._pendingModalBack.onBack || game.ui._pendingModalBack.fn;
    backOpts.backLabel = game.ui._pendingModalBack.backLabel || game.ui._pendingModalBack.label;
    game.ui._pendingModalBack = null;
  }
  const body = h('div', {
    class: 'cn companion-panel',
    onkeydown: (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const row = e.target?.closest?.('.row');
        if (!row || !body.contains(row)) return;
        const btns = [...row.querySelectorAll('button:not(:disabled)')];
        const idx = btns.indexOf(e.target?.closest?.('button'));
        if (idx < 0 || btns.length < 2) return;
        e.preventDefault();
        audio.sfx('tab');
        btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const btns = [...body.querySelectorAll('[data-companion-nono-slices], [data-companion-event] button:not(:disabled)')];
        const idx = btns.indexOf(e.target?.closest?.('button'));
        if (idx < 0 || btns.length < 2) return;
        e.preventDefault();
        audio.sfx('tab');
        btns[(idx + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
      }
    },
  }); let dialog;
  const openDialogue = (event, lines, done) => { dialog.close(true); game.ui.withBack(() => companionPanel(game, { ...backOpts, focusSelector: `[data-companion-event="${event.id}"] button:not(:disabled)` }), '共同日常', () => conversation(game, event, lines, done)); };
  const render = () => {
    const prevScroll = body.scrollTop || 0;
    const ae = globalThis.document?.activeElement;
    const prevSel = ae && body.contains?.(ae)
      ? (ae.hasAttribute?.('data-companion-nono-slices') ? '[data-companion-nono-slices]'
        : ae.closest?.('[data-companion-event]') ? `[data-companion-event="${ae.closest('[data-companion-event]').dataset.companionEvent}"] button:not(:disabled)` : '') : '';
    const doneCount = COMPANION_EVENTS.filter((e) => companion.info(e.id)?.complete).length;
    const love = S.live?.nonoy?.love || 0;
    const eventArt = { tea: 'day-tea', corner: 'event-corner', photo: 'event-photo' };
    body.replaceChildren(
    sceneHead({ art: 'day-nonoy', face: npcIco('nonoy'), title: '和诺诺伊的共同日常', sub: `拍立得典藏 ${doneCount}/${COMPANION_EVENTS.length}`,
      side: [heartBar(love, LOVE_MAX), game.ui.nonoySlicesPanel ? h('button', {
        type: 'button', class: 'btn alt sm bento-tile', 'data-companion-nono-slices': '',
        onclick: () => { audio.init(); audio.sfx('click'); dialog.close(true); game.ui.withBack(() => companionPanel(game, { ...backOpts, focusSelector: '[data-companion-nono-slices]' }), '共同日常', () => game.ui.nonoySlicesPanel()); },
      }, svg('home'), '诺诺伊的日常') : null] }),
    faceSay(npcIco('nonoy'), '一起喝茶、商量一处角落、留下一张合照。看过的都能随时重温。'),
    h('div', { class: 'companion-events' }, COMPANION_EVENTS.map(event => {
      const info = companion.info(event.id), active = info.record?.status === 'active', ready = companion.ready(game,event.id);
      const way = info.locked || info.complete || (active && ready) ? null : wayThere(game, event.id, active ? info.record : null);
      return h('section', { class: 'cn-block bento-row-card' + (info.complete ? ' ok' : ''), 'data-companion-event': event.id },
        panelArt(eventArt[event.id]),
        h('h4', {}, event.name, h('em', { class: info.locked ? 'no' : '' }, info.complete ? '已成为回忆' : active ? '约定进行中' : info.locked ? '尚未开始' : '可以相约')),
        h('p', {}, info.locked ? info.reason : event.hint),
        !info.locked && !active && !info.complete && way ? h('p', {}, '约定要当面说。她白天在大纸鹤旁，晚上在她家。') : null,
        active && event.id === 'corner' ? h('p', {}, cornerPair() ? '灯与座椅已经布置好，回去告诉她吧。' : '须在接下约定后摆放，并退出装修确认；收回的摆件不会计入。') : null,
        active && event.id === 'photo' && info.record.shot ? h('p', {}, `第 ${info.record.shot} 张照片已记录，可以分享了。`) : null,
        info.complete ? h('div', { class: 'companion-memory-box bento-row-card' },
          h('p', {}, `${gameDate(info.record.doneDay).key} · ${event.id === 'tea' ? HL.teaMemoryLine(life().tea.talk, (HL.teaTopics().find(t=>t.id===life().tea.talk)||{}).label) : event.memory}`),
          event.id === 'tea' && life().tea.next ? h('p', { class: 'hl-line' }, life().tea.next) : null,
          event.id === 'tea' && life().tea.linger ? h('p', { class: 'hl-line' }, HL.teaLingerLine()) : null,
          event.id === 'corner' ? h('p', { class: 'hl-line' }, `你给这里起的名字：${life().corner.title || '还没起'}`) : null,
          event.id === 'corner' && life().corner.night ? h('p', { class: 'hl-line' }, HL.cornerNightLine(!!life().light.scene)) : null,
          event.id === 'corner' && life().corner.compare ? h('p', { class: 'hl-line' }, life().corner.compare.note) : null,
          event.id === 'corner' ? (() => { const p = (state().events.corner?.placed || [])[0]; return p ? h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { audio.init(); audio.sfx('click'); const loc = HL.cornerLocate({ gx: p.gx, gz: p.gz, zone: 'house' }); if (loc) game.ui.toast('这个角落就在' + loc.label); } }, '回到那个角落看看') : null; })() : null,
          event.id === 'photo' && life().photo.next ? h('p', { class: 'hl-line' }, life().photo.next) : null,
          event.id === 'photo' && Object.entries(HL.PHOTO_SEASONS).map(([, v]) => v).filter(v => (life().photo.seasons || []).includes(v.id)).length > 0 ?
            h('p', { class: 'hl-line' }, '收集到的季节合影：' + HL.PHOTO_SEASONS.filter(v => (life().photo.seasons || []).includes(v.id)).map(v => v.label).join('、')) : null,
          event.id === 'photo' && info.record.shot ? h('p', { class: 'hl-line' }, `回忆封面：${(HL.photoCover(info.record.shot) || {}).label}`) : null,
          event.id === 'photo' && life().photo.detail ? h('p', { class: 'hl-line' }, life().photo.detail) : null,
          event.id === 'photo' && life().photo.pose ? h('p', { class: 'hl-line' }, (HL.photoPoses().find(p => p.id === life().photo.pose) || {}).line || '') : null,
          h('button', { type: 'button', class:'btn alt sm bento-tile',onclick:()=>{ audio.init(); audio.sfx('click'); openDialogue(event,[...event.intro,...event.end], () => companionPanel(game, { ...backOpts, focusSelector: `[data-companion-event="${event.id}"] button:not(:disabled)` })); }},'重看对白')) :
        h('div', {class:'row cn-act bento-stat-bar'},
          h('span',{class:'companion-reward-tag'},svg('gift'), `首次完成 +${event.coins} 噗灵`),
          way ? h('button', { type: 'button', class: 'btn gold sm bento-tile', 'data-companion-way': '', disabled: !way.go, onclick: async () => {
            audio.init(); audio.sfx('click');
            const source = S;
            dialog.close(true);
            if (await way.go() || S !== source) return;
            companionPanel(game, backOpts);
          } }, way.label) :
          h('button',{ type: 'button', class:'btn gold sm bento-tile',disabled:info.locked || (active && !ready),onclick:async()=>{
            audio.init(); audio.sfx('click');
            if(!active) {
              if(companion.start(game,event.id)) {
                // 接下约定时给出一句按最近小事变化的开场
                const recent = Object.values(life().seat.notes || {}).slice(-1)[0] || '';
                openDialogue(event, event.id === 'tea' ? HL.teaIntroVariants(recent) : event.intro);
              }
            } else if(companion.ready(game,event.id)) {
              const prep = event.id === 'tea' ? await teaPrep(game) : event.id === 'corner' ? await cornerPrep(game) : await photoPrep(game);
              if (prep === false) return;
              game.town.act('work',0.6);
              const extra = event.id === 'tea' ? [HL.teaSnackRecall(life().tea.snack ? dishLabel(life().tea.snack) : ''), (HL.teaTopics().find(t=>t.id===life().tea.talk)||{}).line || ''].filter(Boolean) : [];
              openDialogue(event, [...extra, ...event.end], () => {
                finish(game,event.id);
                const lif = life();
                if (event.id === 'tea') { lif.tea.next = HL.teaNextLine(lif.tea.talk, lif.tea.talk === 'today' ? '今天' : ''); lif.tea.linger = true; saveLife(); game.ui.toast(HL.teaCornerSeed()); }
                if (event.id === 'corner') { lif.corner.visit = dayText(); saveLife(); game.ui.toast(HL.cornerVisitLine('诺诺伊', lif.corner.title)); }
                if (event.id === 'photo') { lif.photo.next = HL.photoNextLine(); saveLife(); }
              });
            }
          }}, !active ? '和她说说这个约定' : '一起完成约定')));
    })));
    if (prevScroll) body.scrollTop = prevScroll;
    if (prevSel) body.querySelector?.(prevSel)?.focus?.({ preventScroll: true });
  };
  render();
  const offs = [bus.on('companionChanged', render), bus.on('stateReplaced', render)];
  dialog = game.ui.modal(body,{ribbon:'共同日常',cls:'live-modal nono-modal',onBack:backOpts.onBack,backLabel:backOpts.backLabel,onClose:()=>offs.forEach(fn=>fn?.())});
  if (backOpts.focusSelector) body.querySelector?.(backOpts.focusSelector)?.focus?.({ preventScroll: true });
  return dialog;
}

export function installCompanionEvents(game, ui = game.ui) {
  state(); if(game.companionInstalled)return;game.companionInstalled=true;
  ui.companionPanel=(opts)=>companionPanel(game,opts);
  game.town.inter.push({id:'companionTea',x:TEA.x,z:TEA.z,r:1.65,prio:0.15,label:()=>state().events.tea?.status==='active'?'两杯茶 · 和诺诺伊坐一会儿':'茶桌旁的共同回忆',act:()=>companionPanel(game)});
  bus.on('decorEditCommitted',payload=>companion.committed(payload));
  bus.on('photoTaken',payload=>companion.photographed(game,payload));
  bus.on('reset',state);
  bus.on('stateReplaced',state);
}
