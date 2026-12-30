// 奇想染坊 · 局内 HUD 构建与刷新、机关/道具手感反馈及结算面板呈现
// 显式接收 DyeGame 实例 g，保持单向依赖（dye.js -> dye-feel-and-hud.js）。
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { S } from '../../core/state.js';
import { buzz } from '../../ui/press-feedback.js';
import { nextPaint } from './dye-loading.js';
import { account } from '../../core/account.js';
import { createDyeHud } from './dye-hud.js';
import { DyeInput } from './dye-input.js';
import { DyeDuet, practiceFinish } from './dye-duet.js';
import { PatrolGuide, StitchGuide } from './dye-guides.js';
import { openDyeResult } from './dye-result.js';
import { clothColors } from './dye-art.js';
import { TEAMS_ORDER_VARIANT, teamRoleOf } from '../../shared/dye-teams.js';
import { stitchCounts } from '../../shared/dye-stitches.js';
import { GUARD_DUTY } from '../../shared/dye-patrol.js';
import {
  FIELD, MATCH, TOOLS, DYE_MAPS, phaseAt, dyeFinale, finaleStart, EVENTS,
  SKILL, PINGS, PING_COOLDOWN,
  machineOpenFor, ITEMS, CANYON, dyeMapOf, mechPrompt, patternScore,
} from '../../shared/dye.js';

export const dayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// —— 场景材质预热与加载屏推进 ——
export async function prepareDyeLoad(g) {
  const loader = g.loader, t0 = performance.now();
  loader?.setStage(0.45, '正在准备角色和机关…');
  await nextPaint();
  const renderer = app.renderer, hidden = [];
  try {
    g.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    if (renderer?.compileAsync) await Promise.race([renderer.compileAsync(g.scene, g.camera), new Promise((r) => setTimeout(r, 5000))]);
    else renderer?.compile?.(g.scene, g.camera);
  } catch { /* 预编译只是省卡顿，失败了第一帧还会再编 */ }
  for (const o of hidden) o.visible = false;
  loader?.setStage(0.8, '马上就好…');
  await nextPaint();
  await nextPaint();
  const rest = 900 - (performance.now() - t0);
  if (rest > 0) await new Promise((r) => setTimeout(r, rest));
  loader?.setStage(1, g.net?.local ? '准备好了' : '准备好了，等其他人…');
  if (g.net?.loaded) {
    try { await g.net.loaded(); } catch { /* 上报丢了也有服务器超时兜底 */ }
  } else g._closeLoader();
}

// —— HUD 构建与开局/退出/聊天标点交互 ——
export function buildDyeHud(g) {
  if (g.net?.duet) {
    g.duet = new DyeDuet(g);
    g.hud = g.duet;
    g.input = g.duet;
    g._refreshScores();
    return;
  }
  const pen = g.mode === 'pattern' && g.net?.local ? id => g.stitchGuide?.choose(id) : null;
  const patrol = g.net?.patrol ? id => g.patrolGuide?.choose(id) : null;
  const hud = createDyeHud({
    mode: g.mode, mapTheme: g.mapTheme, skills: !!g.net?.skills,
    onPen: pen, onPatrol: patrol, surgeAvailable: !g.net?.local || !!g.net.skills,
    stitches: pen ? () => g.net.swatch?.target?.sites || g.net.stitches().sites : null,
    orders: g.teamsVariant === 'order' ? TEAMS_ORDER_VARIANT.zones : null,
    flat: () => g.match?.layout === 'flat', effect: () => g.match?.effect, localIndex: () => g.me.i,
    onQuit: () => g._askQuit(), onTool: (id) => g._pickTool(id), onTactical: () => g._toggleTactical(),
    onStick: (x, y) => g.input?.setTouchMove(x, y), onFire: (on) => g.input?.setTouchFire(on), onAim: (a) => g.input?.setTouchAim(a),
    onPing: (t) => g._ping(t), onSprint: (on) => g.input?.setTouchSprint(on),
    onInteract: () => g.input?.triggerInteract(), onInteractHold: (on) => g.input?.setTouchInteract(on),
    onItemHold: (on) => g.input?.setTouchItem(on), onSurge: () => g._useSurge(),
    onToolSkill: () => castDyeSkill(g), onUltraSignal: () => claimDyeSignal(g),
    onChat: () => { audio.sfx('click'); g.ui?.openInGameChat?.('room'); },
  });
  g.hud = hud;
  if (g.net?.practice) {
    hud.els.timer.replaceWith(practiceFinish(g));
    hud.els.timer.hidden = true;
  }
  hud.setPingAvailable(!(g.net?.local && g.mode === 'brawl'));
  g.input = new DyeInput({
    onQuit: () => {
      if (g.hud?.els?.mapWrap?.classList.contains('big')) { g.hud.els.mapWrap.click(); return; }
      if (g.tactical) { g._toggleTactical(); return; }
      if (g.trial) { g._endTrial(); return; }
      g._askQuit();
    },
    onTool: (id) => g._pickTool(id), onTactical: () => g._toggleTactical(), onTrial: () => g._toggleTrial(),
    onSurge: () => g._useSurge(), onPing: (type) => g._ping(type),
    onToolSkill: () => pen ? pen('brush') : patrol ? patrol('call') : castDyeSkill(g),
    onSignal: () => pen ? pen('eraser') : patrol ? patrol('swap') : claimDyeSignal(g),
    onZoom: (d) => { g.field.setZoom((g.field.camZoom ?? 0.84) + d * 0.06); },
    onWheelMode: (m) => g.hud?.toast(m === 'zoom' ? '滚轮：缩放镜头（V 切换为换工具）' : '滚轮：切换工具（V 切换为缩放镜头）', 1800),
    onPingWheel: (st) => g.hud?.pingWheel?.(st), onTouchDetected: () => hud.setTouch(true),
  }).attach();
  hud.setTool(g.me.tool);
  if (pen) {
    g.stitchGuide = new StitchGuide(g);
    hud.setPen(g.patternTool);
  }
  if (patrol) g.patrolGuide = new PatrolGuide(g);
  hud.setStampVisible(false);
  hud.setTime(0, g.duration);
  hud.setPhase(g.mode === 'pattern' ? { id: 'pattern', name: '合作印花', hint: '把布染成今天的图案' } : phaseAt(0, g.duration));
  hud.el.classList.add('dye-hud-play');
  g._refreshScores();
  syncDyeTacticalHud(g);
}

export async function runDyeCountdown(g) {
  g.state = 'intro';
  if (!g.trialOffered) {
    g.trialOffered = true;
    g.hud?.toast('新手可先按 T 试用 10 秒：喷幅与耗料会实测显示', 4200);
  }
  for (const t of ['3', '2', '1']) {
    if (g.dead) return;
    g.hud?.setCount(t); audio.sfx('tick');
    if (!(await g._waitWhilePaused(0.62))) return;
  }
  if (g.dead) return;
  g.hud?.setCount('开染！'); audio.sfx('go');
  g.state = 'play';
  await g._waitWhilePaused(0.55);
  g.hud?.setCount('');
  const mapDef = dyeMapOf(g.mapTheme);
  g.hud?.toast(g.mode === 'pattern' ? `合作把布染成「${g.pattern?.name || '图案'}」！` : `${mapDef.icon} ${mapDef.name} · ${mapDef.hint}`, 3200);
}

export async function askDyeQuit(g) {
  if (g.dead || g._quitAsk) return;
  g._quitAsk = true;
  const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const wasPaused = g.paused;
  if (!wasPaused) g.pause();
  const text = g.net && !g.net.local
    ? '离开会结束这局联机，朋友的比赛也会一起结束；这一局的布料不会保存。'
    : g.state === 'play' ? '这局还没染完，离开后这一局的布料进度不会保存。' : '要离开染坊吗？';
  const ok = await g.ui.confirm('离开染坊', text, '离开');
  g._quitAsk = false;
  if (!ok) {
    if (!wasPaused) g.resume();
    const ft = (prevFocus?.isConnected && !prevFocus.disabled && prevFocus) || g.hud?.els?.quit;
    ft?.focus?.({ preventScroll: true });
    return;
  }
  if (g.net?.authoritative) await g.net.leave();
  g._finish('quit');
}

export function pingDye(g, type) {
  const def = PINGS[type];
  if (!def || g.paused || g.now - (g._pingAt || -9) < PING_COOLDOWN) return;
  g._pingAt = g.now;
  g.hud?.cooldown?.('ping', PING_COOLDOWN, PING_COOLDOWN);
  const x = g.me.x, z = g.me.z;
  g._showPing(type, g.me.i, x, z, g.me.name);
  if (g.net?.connected && typeof g.net.send === 'function') g.net.send({ t: 'ping', type, x, z, by: g.me.i, name: g.me.name });
  else g.hud?.toast(`${def.icon} ${def.label}`, 1400);
}

export function showDyePing(g, type, by, x, z, name) {
  const def = PINGS[type];
  if (def) g.hud?.ping?.(def, x / FIELD.cols, z / FIELD.rows, name || '队友');
}

export function sendDyeChat(g, rawText) {
  const clean = typeof rawText === 'string' ? rawText.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
  if (!clean || g.dead) return false;
  const x = g.me?.x ?? FIELD.cols / 2, z = g.me?.z ?? FIELD.rows / 2, myName = g.me?.name || g._myName();
  g.hud?.chatBubble?.(x / FIELD.cols, z / FIELD.rows, myName, clean, '#ff8fb1');
  if (g.net && (!g.net.local || g.net.lan) && typeof g.net.chat === 'function') void g.net.chat(clean).catch(() => {});
  else account.onRoomChat?.({ roomKind: 'dye', i: g.me?.i || 1, name: myName, text: clean, isSelf: true, at: Date.now() });
  return true;
}

export function addDyeCharge(g, cells) {
  // 权威局的充能来自 applyStroke 的真实格数，不再按显示面积二次叠加。
  if (g.net) return;
  const s = g.surge;
  if (!s || s.charge >= SKILL.max) return;
  s.charge = Math.min(SKILL.max, s.charge + cells * SKILL.gainPerCell);
  g.hud?.setSkill?.(s.charge, SKILL.max, g._surgeOn(), g.surgeUntil ? g.surgeUntil - g.now : 0);
}

export function useDyeSurge(g) {
  if (g.paused || g.state !== 'play' || g._surgeOn()) return;
  let res;
  if (g.net) {
    res = g.net.skills?.ultimate();
  } else if (g.surge?.charge >= SKILL.max) {
    g.me.specialGauge = SKILL.max;
    res = DYE_MAPS.triggerUltimate(g.me.tool, g.me, g.match.grid);
  }
  if (!res?.ok) return;
  g.surge.charge = 0;
  g.surgeUntil = g.now + SKILL.duration;
  for (const c of res.paintedCells || []) g.field?.pop(c.x, c.z, c.radius || 2.6, g.me.i);
  if (!g.net) g._refreshScores();
  audio.sfx('whoosh');
  g.hud?.toast(`${res.name} · 新染 ${res.changed ?? res.boardPainted} 格 · ${SKILL.duration} 秒回墨`, 2100);
  g.hud?.setSkill?.(0, SKILL.max, true, SKILL.duration);
  syncDyeTacticalHud(g);
}

export function pickDyeTool(g, id) {
  if (!g.hud || g.dead || g.net?.swatch) return;
  if (g.mode === 'pattern' && g.patternTool !== 'spray') {
    g.patternTool = 'spray';
    g.hud.setPen('spray');
  }
  const list = ['spray', 'roller', 'bubble'];
  if (id === 'prev' || id === 'next') {
    const cur = list.indexOf(g.me.tool);
    id = list[(cur + (id === 'next' ? 1 : list.length - 1)) % list.length];
  }
  if (id === 'stamp') { g._castStamp(); return; }
  if (g._stampCast || !TOOLS[id] || !list.includes(id)) return;
  g.me.tool = g._desiredTool = id;
  g.hud.setTool(id);
  syncDyeTacticalHud(g);
  audio.sfx('tab'); buzz(6);
}

function stampCooldown(g) {
  if (Number.isFinite(g.me.stampCd)) return g.me.stampCd;
  // 旧房间没有下发冷却，退回本机对局时钟。
  return Math.max(0, (g._stampReadyAt || 0) - g.now);
}

export function castDyeStamp(g) {
  if (!g.hud || g.dead || g.paused || g.state !== 'play' || g._stampCast) return;
  if (!g.stampOpen) {
    const left = Math.max(1, Math.ceil(finaleStart(g.duration) - g.time));
    g.hud.toast(g.mode === 'pattern' ? '合作印花不使用巨型印章' : `还有 ${left} 秒进入染色狂欢，届时可盖章`, 2000);
    return;
  }
  const cd = stampCooldown(g);
  if (cd > 0) { g.hud.toast(`印章冷却中 · 还要 ${Math.ceil(cd)} 秒`, 1200, 2); return; }
  g._stampCast = { prev: g.me.tool === 'stamp' ? (g._desiredTool || 'spray') : g.me.tool, until: g.now + 0.6, fired: false };
  g.me.tool = 'stamp'; g.hud.setTool('stamp');
  audio.sfx('tab'); buzz(12);
}

export function applyDyeStampCast(g, p) {
  const c = g._stampCast;
  if (!c) return;
  p.tool = 'stamp'; p.input.paint = true;
  if (p.stampCd > 0.5 && !c.fired) {
    c.fired = true;
    g.field?.shake?.(0.55); audio.sfx('boing'); buzz([14, 24, 16]);
  }
  if (c.fired || (g.net?.authoritative && g.now >= c.until) || g.now >= c.until + 3) {
    g._stampCast = null;
    if (!Number.isFinite(p.stampCd)) g._stampReadyAt = g.now + TOOLS.stamp.rate;
    p.input.paint = false; p.tool = g._desiredTool = c.prev;
    g.hud?.setTool(c.prev);
    g.hud?.cooldown?.('stamp', stampCooldown(g), TOOLS.stamp.rate);
  }
}

// —— 局内手感反馈与 HUD 刷新 ——
function castDyeSkill(g) {
  if (g.paused || g.state !== 'play' || g.tactical || g._stampCast) return;
  const action = g.net?.skills?.cast();
  if (!action) return;
  if (!action.ok) {
    if (action.remaining) g.hud.toast(`${action.skill.title}还需 ${Math.ceil(action.remaining)} 秒`, 900);
    return;
  }
  const { effect, skill, end } = action;
  const label = effect.kind === 'beam' ? `远射新染 ${action.changed} 格`
    : effect.kind === 'dash' ? '移动留下色带' : '碰到对手或 3 秒后爆开';
  if (end) g.field.pop(end.x, end.z, 1.6, g.me.i);
  if (effect.kind === 'bubbles') for (const pos of g.net.skills.bubbles) g.field.pop(pos.x, pos.z, 1.5, g.me.i);
  audio.sfx('whoosh'); buzz(10);
  g.hud.toast(`${skill.name} · ${label}`, 1350);
  syncDyeTacticalHud(g);
}

function claimDyeSignal(g) {
  if (g.state !== 'play' || g.paused || g.tactical) return;
  const skills = g.net?.skills;
  if (g.net && !skills) return;
  const hint = skills?.signalHint();
  if (hint) {
    g.hud.toast(`${hint} · 在中央圆圈内领先才能开启`, 1700);
    return;
  }
  const res = skills ? skills.claimSignal() : DYE_MAPS.claimUltraSignal(g.match, g.me.i);
  if (!res?.ok) return;
  audio.sfx('fanfare'); buzz([16, 24, 18]);
  g.field.pop(FIELD.cols / 2, FIELD.rows / 2, 3.2, g.me.i);
  g.hud.toast('中场喷泉开启 · 每秒自动染色，持续 12 秒', 2000);
  syncDyeTacticalHud(g);
}

function syncDyeTacticalHud(g) {
  const skills = g.net?.skills;
  if (!skills || !g.hud?.el) return;
  const action = skills.player, s = skills.session;
  const rawTool = action.tool === 'stamp' ? g._desiredTool || 'spray' : action.tool;
  const tool = DYE_MAPS.toolSkills[rawTool] || DYE_MAPS.toolSkills.spray;
  const blockUntil = Math.max(action.toolSkillCd?.[rawTool] || 0, action.activeSkillEffect?.until || 0);
  const sp = s.match.ultraSignal;
  g.surge.charge = skills.gauge;
  g.hud.el.dataset.ultimateGauge = String(skills.gauge);
  g.hud.el.dataset.inkSwim = action.inkSwim?.state || '';
  g.hud.setAbilities(tool, blockUntil - s.time, skills.signalHint(), !!sp?.active, s.match.ultraSignalsClaimed >= 2);
  g.field.showSkills(skills, app.quality === 'low');
}

function getInkHudNode(g) {
  if (g._inkHudNode?.isConnected) return g._inkHudNode;
  const el = g.hud?.els?.ink || g.hud?.els?.inkWrap || g.hud?.el?.querySelector?.('.dye-hud-ink, .dye-ink, [data-hud="ink"]');
  if (el) g._inkHudNode = el;
  return el || null;
}

function inkCue(g) {
  const p = g.me;
  if (p.starUntil > g.time) return ['star', '免耗墨'];
  if (g._surgeOn?.()) return ['surge', '技能回墨'];
  if (p.ink >= MATCH.inkMax) return ['full', '染料已满'];
  if (p.ink <= MATCH.inkLow && (p.sprinting || p.sprint)) return ['low', '松开冲刺'];
  if (p.ink <= MATCH.inkLow && p.input?.paint) return ['low', '松手回墨'];
  if (p.submerging || p.inkSwim?.submerging) return ['refill', '潜彩回墨'];
  if (p.resting) return ['refill', '加速回墨'];
  if (p.ink <= MATCH.inkLow) return ['low', '回墨中'];
  return ['normal', '染料'];
}

const quietMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

function syncDyeSupplies(g) {
  const root = g.hud?.el;
  if (!root) return;
  const ink = g.me.ink;
  const [state, label] = inkCue(g);
  g.hud.setInk(ink, state, label);
  if (g.stampOpen) g.hud.cooldown('stamp', stampCooldown(g), TOOLS.stamp.rate);
  if (g._pingAt != null) g.hud.cooldown('ping', Math.max(0, g._pingAt + PING_COOLDOWN - g.now), PING_COOLDOWN);
  if (root.dataset.inkState !== state) {
    root.dataset.inkState = state;
    root.classList.toggle('is-ink-low', state === 'low');
    root.classList.toggle('is-ink-refill', state === 'refill');
    root.classList.toggle('is-ink-surge', state === 'surge' || state === 'star');
  }
  if (quietMotion?.matches) return;
  if (state === 'low') g._inkWasLow = true;
  else if (g._inkWasLow && ink >= 96) {
    g._inkWasLow = false;
    audio.sfx('tick');
    getInkHudNode(g)?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 280, easing: 'ease-out' });
  }
  const interval = state === 'low' ? 0.72 : (state === 'refill' || state === 'surge') ? 0.95 : 0;
  if (interval > 0 && g.now - (g._inkBreathAt || -9) >= interval) {
    g._inkBreathAt = g.now;
    const peak = state === 'low' ? 'scale(1.08)' : 'scale(1.045)';
    getInkHudNode(g)?.animate?.([
      { transform: 'scale(1)', filter: 'brightness(1)' },
      { transform: peak, filter: state === 'low' ? 'brightness(1.22)' : 'brightness(1.12)' },
      { transform: 'scale(1)', filter: 'brightness(1)' },
    ], { duration: interval * 920, easing: 'ease-in-out' });
  }
}

export function onDyeLost(g, info) {
  g.hud?.pulseLost?.();
  if (g.now - (g._lostAt ?? -9) < 2.6) return;
  g._lostAt = g.now;
  const who = g._nameOf?.(info.by) || '对手';
  g.hud?.toast(`${who}抢走了你 ${info.n} 格 · 快去补回来`, 1800);
}

export function hintDyeInk(g) {
  if (g.now - (g._inkHintAt ?? -9) < 2 || g.me.starUntil > g.time) return;
  g._inkHintAt = g.now;
  if (!quietMotion?.matches) getInkHudNode(g)?.animate?.([
    { transform: 'scale(1)', filter: 'brightness(1)' },
    { transform: 'scale(1.14) rotate(-4deg)', filter: 'brightness(1.3)' },
    { transform: 'scale(0.95) rotate(3deg)', filter: 'brightness(1.15)' },
    { transform: 'scale(1)', filter: 'brightness(1)' },
  ], { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  g.hud?.toast(`染料不足，松开喷涂和冲刺。停喷 ${MATCH.idleAfter} 秒后回墨加快。`, 1700);
  audio.sfx('error');
  buzz(10);
}

export function drainDyeFx(g) {
  const fx = g.match.fx;
  if (!fx || !fx.length) return;
  for (const f of fx.splice(0, fx.length)) {
    if (f.t === 'pop' || f.t === 'spray') {
      g.field.pop(f.x, f.z, f.r, f.c);
      if (f.c === g.me?.i && g.now - (g._paintFeelAt || -1) > 0.095) {
        g._paintFeelAt = g.now;
        const tool = g.me?.tool || 'spray';
        if (tool === 'stamp' || f.r >= 3.2) { g.field?.shake?.(0.45); buzz(12); }
        else if (tool === 'bubble' && f.t === 'pop') { audio.sfx('bubble'); buzz(7); }
        else if (tool === 'roller') { audio.sfx('pop', -1); buzz(4); }
        else if (f.t === 'pop') audio.sfx('pop', 2);
      }
    }
  }
}

export function updateDyeItemFeel(g) {
  const me = g.me, key = (me.item || '') + ':' + (me.uses || 0);
  if (key !== g._itemKey) {
    const prev = g._itemKey;
    g._itemKey = key;
    g.hud?.setItem?.(me.item, ITEMS[me.item], me.uses);
    const [prevKind, prevUses] = (prev || ':0').split(':');
    if (prevKind && (me.item !== prevKind || (me.uses || 0) < Number(prevUses)) && !(me.item && me.item !== prevKind)) {
      audio.sfx({ bomb: 'whoosh', boot: 'boing', star: 'sparkle', shield: 'equip' }[prevKind] || 'tab');
      buzz(prevKind === 'boot' ? 16 : 12);
    }
  }
  if (me.item === 'bomb' && me.input?.item) {
    const def = ITEMS.bomb, aim = me.input.aim, a = Number.isFinite(aim?.a) ? aim.a : me.a;
    const d = Math.max(def.min, Math.min(def.max, Number.isFinite(aim?.d) ? aim.d : def.range));
    g.field?.setItemAim({ by: me.i, x0: me.x, z0: me.z, x1: Math.max(1, Math.min(FIELD.cols - 1, me.x + Math.cos(a) * d)), z1: Math.max(1, Math.min(FIELD.rows - 1, me.z + Math.sin(a) * d)) });
  } else g.field?.setItemAim(null);
}

export function onDyeItemPicked(g, li) {
  audio.sfx('pick');
  buzz(10);
  g.hud?.toast(`捡到${li.name} · ${ITEMS[li.kind]?.howTo || ''}`, 2600);
}

export function onDyeBlast(g, b) {
  const mine = b.by === g.me.i, near = Math.hypot(b.x - g.me.x, b.z - g.me.z) < 16;
  if (b.kind === 'launch') {
    g.field?.pressButton(b.r); g.field?.pop?.(b.x, b.z, 1.8, b.by || g.me.i);
    if (mine) { g.field?.shake?.(0.45); audio.sfx('boing'); buzz([14, 24, 16]); }
    else if (near) { g.field?.shake?.(0.2); audio.sfx('bounce'); }
    return;
  }
  if (b.kind === 'zipfull') {
    g.field?.zipSweep(b.x); g.field?.shake(0.8); audio.sfx('fanfare');
    g.hud?.toast(`${mine ? '你' : g._nameOf(b.by)}把裂谷全线拉合了！现在哪里都能过河`, 2400);
    return;
  }
  g.field?.pop(b.x, b.z, b.r, b.by);
  if (b.kind === 'fling') { g.field?.shake(1); audio.sfx('whoosh'); if (mine) buzz([18, 30, 28]); }
  else if (b.kind === 'bloom') { if (near) audio.sfx('bubble'); }
  else if (b.kind === 'pad') {
    g.field?.padBurst(b.x, b.z);
    if (near) { g.field?.shake(0.9); audio.sfx('water'); }
    if (mine) { audio.sfx('boing'); buzz([12, 24, 22]); }
  } else if (b.kind === 'tear') { if (near) audio.sfx('paper'); if (mine) buzz([6, 12, 6, 12, 14]); }
  else if (b.kind === 'yarn') { if (near) audio.sfx('bounce'); }
  else if (b.kind === 'steam') { if (near) audio.sfx('sizzle'); }
  else if (b.kind === 'hangend') { if (mine) { audio.sfx('place'); buzz(12); } }
  else if (b.kind === 'glob') { if (mine) audio.sfx('pop', 4); }
  else if (b.kind === 'bomb') { if (near) { g.field?.shake(1); audio.sfx('water'); buzz(mine ? 24 : 12); } }
  else if (b.kind === 'boot' || b.kind === 'button') {
    if (mine) { g.field?.shake(0.6); audio.sfx('bounce'); buzz([12, 20]); }
    else if (near) audio.sfx('bounce');
  } else if (b.kind === 'shield') { if (near) audio.sfx('bubble'); }
  else if (b.kind === 'zipend' && mine) { g.field?.shake(0.5); audio.sfx('success'); buzz([14, 30, 20]); }
}

export function updateDyeZipFeel(g) {
  const zip = g.match.effect?.zip;
  if (!zip) return;
  const me = g.me, ride = me.ride ?? -1, s = ride >= 0 ? zip.sliders[ride] : null;
  if (s) {
    if (g._zipRide !== ride) {
      g._zipRide = ride; g._zipRun = 0;
      audio.sfx('equip'); buzz([10, 18]);
      g.field?.pop?.(s.x, CANYON.z, 1.6, me.i);
    }
    if ((s.run || 0) > g._zipRun) {
      g._zipRun = s.run;
      audio.sfx('zip', Math.min(12, s.run * 0.58));
      buzz(s.run % 4 === 0 ? 9 : 5);
      if (s.run % 3 === 0) g.field?.pop?.(s.x, CANYON.z, 1.35, me.i);
      if (s.run % 6 === 0) g.field?.shake?.(0.22);
    }
  } else if (g._zipRide != null && g._zipRide >= 0) {
    g._zipRide = -1; audio.sfx('click'); buzz(6);
  }
  const closed = zip.teeth.reduce((n, t) => n + (t ? 1 : 0), 0);
  if (!s && g._zipClosed != null && closed !== g._zipClosed) {
    const heard = zip.sliders.some((q) => q.by && Math.hypot(q.x - me.x, CANYON.z - me.z) < 14);
    if (heard) audio.sfx('zip', -3);
    else if (closed < g._zipClosed && Math.abs(me.z - CANYON.z) < 10) audio.sfx('tick');
  }
  g._zipClosed = closed;
}

export function updateDyeTaskFeel(g) {
  const kind = g.me.task?.kind || '', was = g._taskKind || '';
  if (kind !== was) {
    g._taskKind = kind; g._taskTick = 0;
    if (kind) { audio.sfx({ crank: 'equip', hanger: 'whoosh', iron: 'sizzle', tear: 'brush' }[kind]); buzz(12); }
    else if (was && was !== 'crank') audio.sfx('click');
  }
  if (!kind) return;
  const age = g.time - g.me.task.at;
  if (kind === 'crank') {
    const n = Math.floor(age / 0.28);
    if (n !== g._taskTick) { g._taskTick = n; audio.sfx('zip', Math.min(12, n * 1.2)); buzz(4); }
  } else if (kind === 'tear') {
    const n = Math.floor(age / 0.09);
    if (n !== g._taskTick) { g._taskTick = n; buzz(5); }
  } else if (kind === 'iron') {
    const n = Math.floor(age / 0.55);
    if (n !== g._taskTick) { g._taskTick = n; audio.sfx('sizzle'); }
  }
}

export function updateDyeMechHint(g) {
  const openAt = g.net && !g.net.local ? machineOpenFor(g.duration) : (g.machineOpenAtOpt ?? machineOpenFor(g.duration));
  if (g.field) g.field.zipOpenAt = openAt;
  if (g.match.layout === 'flat') { g.hud?.setMachine('', false, false); return; }
  if (g.time >= openAt && !g._mechOpened) {
    g._mechOpened = true;
    g.hud?.toast({
      canyon: '拉链头开放了：走到它旁边按住「拉」，骑着它把裂谷拉合',
      turntable: '曲柄开放了：站到舞台中央按住「摇」，松手甩出一圈颜色',
      zipline: '滑索开放了：走到线头点「滑」，塔背面还能推毛线球',
      ribbon: '熨斗开放了：靠近点「开」上车，摇杆转向烫出一路颜色',
      sponge: '机关开放了：对着海绵垫喷到吸饱再踩爆，门前按住「撕」改路线',
    }[g.mapTheme] || '机关开放了', 3000);
    audio.sfx('tab');
  }
  const m = mechPrompt(g.match, g.me, g.time, openAt);
  if (!m) { g.hud?.setMachine('', false, false); return; }
  g.hud?.setMachine(m.tip, m.ready, true, { ...m, near: true, cooldown: m.span });
}

export function stepLocalWorkshopFeel(g, dt) {
  const st = g.match;
  if (g.mode === 'pattern' || g.mode === 'defense' || g.mode === 'teams') {
    const mate = st.players?.find((p) => p.i !== g.me.i && (g.mode !== 'teams' || (p.i % 2) === (g.me.i % 2)));
    if (mate && Math.hypot(mate.x - g.me.x, mate.z - g.me.z) <= 6.2 && g._ownerAt(g.me.x, g.me.z) > 0) {
      g.me.ink = Math.min(100, (g.me.ink || 0) + dt * 6);
      if (g.now - (g._synergyToastAt ?? -20) > 16) {
        g._synergyToastAt = g.now;
        g.hud?.toast('✨ 色彩交融连携！与搭档并肩染色，回墨速度提升', 1800);
      }
    }
  }
  g._cpClock = (g._cpClock || 0) + dt;
  if (g._cpClock >= 1 && typeof DYE_MAPS.evalControlPoint === 'function') {
    g._cpClock = 0;
    const cp = DYE_MAPS.evalControlPoint(g.mapTheme, st);
    const myTeam = g.mode === 'teams' ? (g.me.team || ((g.me.i % 2) === 1 ? 1 : 2)) : g.me.i;
    if (cp.controlled && String(cp.owner) === String(myTeam)) {
      g.me.controlTime = (Number(g.me.controlTime) || 0) + 1;
      g.me.ink = Math.min(MATCH.inkMax, (g.me.ink || 0) + 4 * (cp.inkRegenMul || 1.2));
      DYE_MAPS.chargeSpecialGauge?.(g.me, 4);
      st.streakCount = (Number(st.streakCount) || 0) + 1;
      DYE_MAPS.evalTurfSurge?.(st, st.streakCount);
      const cpX = cp.controlPoint?.gridX ?? FIELD.cols / 2, cpZ = cp.controlPoint?.gridZ ?? FIELD.rows / 2;
      if (g.time >= 45 && !st.ultraSignal?.active && (st.ultraSignalsClaimed || 0) < 2 && Math.hypot((g.me.x || 0) - cpX, (g.me.z || 0) - cpZ) <= 5.2) {
        claimDyeSignal(g);
      }
    }
  }
  if (st.ultraSignal?.active && typeof DYE_MAPS.tickUltraSignalSprinkler === 'function') {
    g._sprinklerClock = (g._sprinklerClock || 0) + dt;
    if (g._sprinklerClock >= 1) {
      g._sprinklerClock -= 1;
      const tick = DYE_MAPS.tickUltraSignalSprinkler(st, st.grid, 1);
      if (tick?.pulsed) {
        for (const c of (tick.paintedCells || []).slice(0, 4)) g.field?.pop?.(c.x + 0.5, c.z + 0.5, 1.3, tick.teamId || g.me.i);
        g._refreshScores?.();
      }
    }
  }
  const pulseStep = Math.floor((g.time || 0) / 30);
  if (g.mapTheme === 'turntable' && pulseStep >= 1 && pulseStep !== g._buttonPulseStep) {
    g._buttonPulseStep = pulseStep;
    if (Math.hypot((g.me.x || 0) - FIELD.cols / 2, (g.me.z || 0) - FIELD.rows / 2) <= 10.8) {
      g.me.ink = Math.min(MATCH.inkMax, (g.me.ink || 0) + 18);
      g._addCharge(20);
      g.field?.pop(FIELD.cols / 2, FIELD.rows / 2, 2.6, g.me.i);
      g.hud?.toast('🎡 中央旋转舞台脉冲！印章充能加速 · 染料 +18', 1900);
    }
  }
  if (g.mode === 'defense' && st.defense && g.duration - g.time <= 35 && !g._bossSpawned && st.defense.enemies?.length) {
    g._bossSpawned = true;
    st.defense.enemies[0].boss = true;
    st.defense.enemies[0].hp = Math.max(st.defense.enemies[0].hp || 3, 5);
    g.hud?.toast('👑 警报：巨型「滚筒墨灵王」压境！快与队友合围净化！', 2800);
  }
  if (g.mode === 'defense' && st.defense) {
    const d = st.defense;
    if (d.phase && d.phase !== g._defensePhase) { g._defensePhase = d.phase; g.hud?.toast(`${d.phaseName || '守护阶段'}：${d.phaseHint || '看清目标再分工'}`, 2600); }
    if (d.incoming?.wave && d.incoming.wave !== g._defenseIncomingWave) { g._defenseIncomingWave = d.incoming.wave; g.hud?.toast(`来敌预警：${d.incomingText || '下一波正在靠近'}`, 2600); }
    if ((d.rescueCount || 0) > (g._defenseRescueCount || 0)) { g._defenseRescueCount = d.rescueCount; g.hud?.toast(`救回订单区 ×${d.rescueCount} · 继续守住三块布`, 2400); }
    if ((d.repairs || 0) > (g._defenseRepairs || 0)) {
      g._defenseRepairs = d.repairs; audio.sfx('sparkle');
      g.field?.pop(g.me.x, g.me.z, 2.2, g.me.i);
      g.hud?.toast('🧵 修补点完成：布料完整度提升！', 1800);
    }
  }
  if (st.lastItem) {
    const key = st.lastItem.id + ':' + st.lastItem.at;
    if (g._itemNotice !== key) {
      g._itemNotice = key;
      g.field?.pop(st.lastItem.x, st.lastItem.z, 3.4, st.lastItem.by);
      if (st.lastItem.by === g.me.i) g._itemPicked(st.lastItem);
    }
  }
  g._machineHint(); g._drainFx();
  g._slideClock = (g._slideClock || 0) + dt;
  if (g._slideClock > 0.36) {
    g._slideClock = 0;
    const moving = Math.hypot(g.me.input.mx || 0, g.me.input.mz || 0) > 0.2;
    if (moving && g._ownerAt(g.me.x, g.me.z) === g.me.i) audio.sfx('step');
  }
}

export function tickLocalHud(g, dt) {
  const st = g.match;
  g.scoreClock += dt;
  if (g.scoreClock > 0.28) { g.scoreClock = 0; g._refreshScores(); }
  g.hudClock += dt;
  if (g.hudClock > 0.1) {
    g.hudClock = 0;
    g.hud?.setTime(g.time, g.duration);
    syncDyeSupplies(g);
    syncDyeTacticalHud(g);
    g.hud?.drawMap(st.grid, st.players, 0.1, st.defense, st.items);
    if (g.surge) g.hud?.setSkill?.(g.surge.charge, SKILL.max, g._surgeOn(), g.surgeUntil ? Math.max(0, g.surgeUntil - g.now) : 0);
    if (g.activeEvent) {
      const left = g.activeEvent.endAt - g.now;
      if (left <= 0) { g.activeEvent = null; g.hud?.setEvent(''); }
      else g.hud?.setEvent(`${g.activeEvent.def.icon} ${g.activeEvent.def.name}`, g.activeEvent.id === 'cat' ? 'cat' : '', { remain: left });
    }
  }
}

export function syncRoomFeel(g, s) {
  if (Array.isArray(s.chat)) {
    for (const c of s.chat) {
      if (c.seq > (g._lastChatSeq || 0)) {
        g._lastChatSeq = c.seq;
        if (c.i !== g.localIndex) {
          const spk = s.players.find(pl => pl.i === c.i) || g.match.players.find(pl => pl.i === c.i);
          const sx = spk?.x ?? FIELD.cols / 2, sz = spk?.z ?? FIELD.rows / 2;
          g.hud?.chatBubble?.(sx / FIELD.cols, sz / FIELD.rows, c.name || '伙伴', c.text, '#7fd6ff');
        }
      }
    }
  }
  g.match.items = s.items || [];
  g.match.shots = s.shots || [];
  for (const blast of s.blasts || []) {
    if (blast.id <= (g._blastSeen || 0)) continue;
    g._blastSeen = blast.id;
    g._onBlast(blast);
  }
  g.match.defense = s.defense;
  if (g.mode === 'defense' && s.defense) {
    if (!g._bossSpawned && s.defense.enemies?.some((e) => e.boss)) {
      g._bossSpawned = true;
      g.hud?.toast('👑 警报：巨型「滚筒墨灵王」压境！快与队友合围净化！', 2800);
    }
    if ((s.defense.repairs || 0) > (g._defenseRepairs || 0)) {
      g._defenseRepairs = s.defense.repairs; audio.sfx('sparkle');
      g.field?.pop(g.me.x, g.me.z, 2.2, g.me.i);
      g.hud?.toast('🧵 修补点完成：布料完整度提升！', 1800);
    }
  }
  if (s.lastItem) {
    const key = s.lastItem.id + ':' + s.lastItem.at;
    if (g._itemNotice !== key && s.time - s.lastItem.at < 2.5) {
      const actor = s.members.find(m => m.i === s.lastItem.by)?.name || '伙伴';
      g.field.pop(s.lastItem.x, s.lastItem.z, 3.4, s.lastItem.by);
      if (s.lastItem.by === g.localIndex) g._itemPicked(s.lastItem);
      else g.hud?.toast(`${actor}捡到了${s.lastItem.name}`, 1600);
    }
    g._itemNotice = key;
  }
  if (s.phase === 'play' && g.mapTheme === 'turntable') {
    const pulseStep = Math.floor((s.time || 0) / 30);
    if (pulseStep >= 1 && pulseStep !== g._buttonPulseStep) {
      g._buttonPulseStep = pulseStep;
      g.field?.pop(FIELD.cols / 2, FIELD.rows / 2, 2.8, g.me?.i || 1);
      g.hud?.toast('🎡 中央旋转舞台脉冲！环状彩带喷涌覆染', 1900);
    }
  }
}

export function syncRoomPlayersAndPools(g, s, gridChanged) {
  if (s.phase === 'play' && Array.isArray(s.flow)) {
    g._seenPools ||= new Set();
    for (const pool of s.flow) {
      const pKey = `${pool.owner}:${Math.round(pool.until * 10)}`;
      if (g._seenPools.has(pKey)) continue;
      g._seenPools.add(pKey);
      if (pool.until - s.time > 7) {
        const shooter = s.players.find(pl => pl.i === pool.owner) || g.match.players.find(pl => pl.i === pool.owner);
        if (shooter) {
          const dx = pool.x - shooter.x, dz = pool.z - shooter.z;
          g.field.launchBubble(shooter, { x: shooter.x, z: shooter.z, a: Math.atan2(dz, dx), d: Math.max(1, Math.hypot(dx, dz)) });
          if (shooter.i === g.localIndex) { audio.sfx('bubble'); buzz(7); }
        }
      }
    }
  }
  g.serverTargets ||= new Map();
  for (const target of s.players) {
    const p = g.match.players.find(p => p.i === target.i);
    if (!p) continue;
    const hadTarget = g.serverTargets.has(p.i);
    const prevInk = p.ink ?? 100, prevMess = p.mess || 0, prevCats = p.cats || 0, prevArea = p.area || 0;
    if (!hadTarget) { p.x = target.x; p.z = target.z; p.a = target.a; }
    g.serverTargets.set(p.i, target);
    if (hadTarget && s.phase === 'play') {
      if (gridChanged && target.tool !== 'bubble' && (target.ink < prevInk - 0.3 || (target.tool === 'stamp' && target.area > prevArea))) {
        const dotR = TOOLS[target.tool]?.dotR || 1;
        g.field.pop(target.x + Math.cos(target.a) * 1.6, target.z + Math.sin(target.a) * 1.6, dotR, target.i);
        if (target.i === g.localIndex && g.now - (g._popSfxAt || -1) > 0.09) {
          g._popSfxAt = g.now;
          if (target.tool === 'stamp') { g.field?.shake?.(0.45); audio.sfx('boing'); buzz(12); }
          else if (target.tool === 'roller') { audio.sfx('pop', -1); buzz(4); }
          else audio.sfx('pop', 2);
        }
      }
      if (p.i === g.localIndex && prevMess <= 0.1 && target.mess > 0.5 && target.messBy) {
        audio.sfx('miss');
        g.hud?.toast(`${g._nameOf(target.messBy)}把你的脸糊成了小花猫`, 1600);
      }
      if (p.i === g.localIndex && target.cats > prevCats) g._countCat();
      if (p.i === g.localIndex && target.area > prevArea) g._addCharge(target.area - prevArea);
    }
    for (const key of ['ink', 'resting', 'submerging', 'sprinting', 'stampCd', 'mess', 'messBy', 'bounce', 'area', 'cats', 'team', 'starUntil', 'shieldUntil', 'stunUntil', 'item', 'uses', 'ride', 'task', 'air', 'buttonCd']) p[key] = target[key];
    if (p.i !== g.localIndex) p.tool = target.tool;
  }
}

export function syncRoomHudAndEvents(g, s, gridChanged) {
  const intro = s.phase === 'countdown';
  const countText = intro ? String(Math.max(1, Math.ceil(s.countdown))) : '';
  if (intro && countText !== g._lastCountText) { g._lastCountText = countText; audio.sfx('tick'); }
  g.hud?.setCount(countText);
  if (g.duet) {
    if (s.phase === 'play' && g.state === 'intro') audio.sfx('go');
    if (s.phase === 'play') g.state = 'play';
    if (gridChanged) g._refreshScores();
    g.duet.sync(s);
    return;
  }
  if (s.phase === 'play' && g.state === 'intro') {
    audio.sfx('go');
    const mapDef = dyeMapOf(g.mapTheme);
    g.hud?.toast(
      g.mode === 'pattern'
        ? `合作把布染成「${g.pattern?.name || '图案'}」！`
        : g.mode === 'defense'
          ? `${mapDef.icon} ${mapDef.name} · 守护三处订单区域，喷涂驱散污渍精灵！`
          : `${mapDef.icon} ${mapDef.name} · ${mapDef.hint}`,
      2800,
    );
  }
  g.state = intro ? 'intro' : s.phase === 'play' ? 'play' : g.state;
  g.stampOpen = dyeFinale(g.mode, s.time, s.duration);
  g.hud?.setStampVisible(g.stampOpen);
  const phase = g.mode === 'pattern' ? { name: '合作印花', id: 'pattern', hint: '一起完成今天的目标图案' } : phaseAt(s.time, g.duration);
  g.hud?.setPhase(phase);
  if (s.phase === 'play' && phase.id !== g._roomPhaseId) {
    const hadPrev = !!g._roomPhaseId;
    g._roomPhaseId = phase.id;
    if (hadPrev && g.mode !== 'pattern' && phase.id === 'finale') {
      g.hud?.toast('染色狂欢！墨水补给加快，巨型印章出现', 3000);
    }
  }
  g.hud?.setTime(s.time, g.duration);
  syncDyeSupplies(g);
  syncDyeTacticalHud(g);
  if (gridChanged || g._scoredVersion !== g.match.grid.version || g._scoredPlayers !== g.match.players.length) {
    g._scoredVersion = g.match.grid.version;
    g._scoredPlayers = g.match.players.length;
    g._refreshScores();
  }
  g.hud?.drawMap(g.match.grid, g.match.players, g.net?.local ? 0.016 : 0.1, g.match.defense, g.match.items);
  g._visualEvents ||= new Set();
  for (const e of s.events) {
    const key = e.id + ':' + e.at + ':' + e.seed;
    if (g._visualEvents.has(key)) continue;
    g._visualEvents.add(key);
    (g.eventLog ||= []).push(e.id);
    if (s.time - e.at > 2 || e.id === 'stamp') continue;
    const def = EVENTS[e.id];
    g.hud?.toast(`${def.icon} ${def.name}：${def.hint}`, 2500);
    if (e.id === 'cat') { g._spawnPaws(e.seed); audio.sfx('meow'); }
    else if (e.id === 'fountain') audio.sfx('water');
    else if (e.id === 'tailor') audio.sfx('whoosh');
  }
  const next = s.nextEvent, recent = s.events[s.events.length - 1];
  if (next && next.at - s.time >= 0 && next.at - s.time <= 4) {
    g.hud?.setEvent(`即将：${EVENTS[next.id].icon} ${EVENTS[next.id].name} · ${Math.ceil(next.at - s.time)}秒`);
  } else if (recent && s.time - recent.at <= 3.5) {
    g.hud?.setEvent(`${EVENTS[recent.id].icon} ${EVENTS[recent.id].name}`);
  } else g.hud?.setEvent('');
}

export function stepRoomFeelAndInterp(g, dt, wrapAngle) {
  if (!g.duet && !g.net.swatch) { g._itemFeel(); g._zipFeel(); g._taskFeel(); g._machineHint(); }
  if (!g.paused && g.state === 'play' && !g.net?.local && Number.isFinite(g.match?.time)) {
    g.match.time = Math.min(g.duration, g.match.time + dt);
  }
  for (const p of g.match.players) {
    const t = g.serverTargets?.get(p.i);
    if (!t) continue;
    const k = g.net?.local ? 1 : Math.min(1, dt * 18);
    if (!g.net?.local && p.air && p.air.dur > 0 && Number.isFinite(g.match?.time)) {
      const airK = Math.max(0, Math.min(1, (g.match.time - p.air.at) / p.air.dur));
      p.x = p.air.x0 + (p.air.x1 - p.air.x0) * airK;
      p.z = p.air.z0 + (p.air.z1 - p.air.z0) * airK;
    } else {
      p.x += (t.x - p.x) * k; p.z += (t.z - p.z) * k;
    }
    let da = t.a - p.a;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    p.a = wrapAngle(p.a + da * k);
  }
  g.field.update(g.paused ? 0 : dt, g.match, g.me);
  if (g.duet) g.duet.frame();
  else if (g.tactical) g._tacticalCamera();
  g.stitchGuide?.frame();
  g.patrolGuide?.frame();
}

// —— 赛后结算面板与高光建议 ——
export function buildDyeAdvice(g, rank, mine) {
  if (g.mode === 'pattern') {
    const thumb = g.authoritativeResult?.thumb;
    const score = thumb ? patternScore(thumb, g.pattern) : g.net?.stitches?.().score;
    if (g.net?.swatch?.done && !g.net.practice) return `原件满分，副本是「${g.net.swatch.done.name}」。到布料柜可以分别试穿这两块布。`;
    if (g.net?.local && !g.duet && !mine.painted) return '下次靠近紫格，点细笔再按住落色。亲自染布才能拿噗灵。';
    if (!score) return '先补发亮的空格，留白处只走不喷。';
    if (score.missed) return `还缺 ${score.missed} 格。靠近亮格中心再落笔，边线留白。`;
    if (score.extra) return `底图已齐，有 ${score.extra} 格溢色。沿着轮廓向内轻点，保留白边。`;
    return g.duet ? '跟着各自的色标换线，交叉走位能更快织完下一种花纹。' : '轮廓和留白都对上了。试试分半边合作，或把这幅图拼成花布。';
  }
  if (g.mode === 'defense') {
    const d = g.authoritativeResult?.defense || g.match?.defense;
    if (g.net?.patrol && !g.net.patrol.qualified) return `在任意圈边按住喷涂，每秒记一次。累计 ${GUARD_DUTY.seconds} 次或亲手驱散 ${GUARD_DUTY.enemies} 只就能计酬。`;
    if (d?.integrity < 30) return '完整度需保住 30%。先拾清洁包，留 15 染料给修补点。';
    const weak = Math.min(...(d?.zones || []));
    if (weak < 60) return `第 ${d.zones.indexOf(weak) + 1} 处订单还差 ${60 - weak} 个百分点。清掉精灵后先补这处。`;
    return '三处订单已守住。下一波来前，先去预告的订单旁补色。';
  }
  if (g.mode === 'teams') {
    const order = g.teamsOrder;
    if (order) {
      const side = mine.team, other = 3 - side;
      const weak = [...order.zones].sort((a, b) => (a[side] - a[other]) - (b[side] - b[other]))[0];
      const name = { left: '左侧', mid: '中央', right: '右侧' }[weak.zone];
      return `${name}订单区最需要人手。我方 ${weak[side]} 格，对面 ${weak[other]} 格，每格值 1.5 分。`;
    }
    return teamRoleOf(g.teamsRole).hint;
  }
  const area = mine?.area || 0;
  if (!area && mine?.painted > 0) return `共涂了 ${mine.painted} 格，最后都被盖住了。收尾前用滚筒把边角抢回来。`;
  if (!area) return '开局先按住涂色并移动，用滚筒沿空白布面铺一条路。';
  const rival = rank.find(p => p.i !== mine.i);
  if (rival?.area > area) return `离首位差 ${rival.area - area} 格，试着从中路切到对方身后，收尾时守住自己的边缘。`;
  if (rival?.area === area) return '并列首位。最后几秒补上边角的空白格，争取单独领先。';
  return g.lostTotal >= 15 ? `本局被抢走 ${g.lostTotal} 格，收尾时沿边缘回补。` : '试试留一次大招，在最后一轮集中补色。';
}

export function buildDyeEventTally(g) {
  if (!g.eventLog?.length) return [];
  const n = {};
  for (const id of g.eventLog) n[id] = (n[id] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([id, k]) => `${EVENTS[id]?.icon || ''}${EVENTS[id]?.name || id}${k > 1 ? '×' + k : ''}`);
}

export async function presentDyeResult(g, payload) {
  g.hud?.setVisible(false);
  const { mine, cloth, counted, players } = payload;
  payload.practice = Boolean(g.net?.practice && g.authoritativeResult?.reason === 'practice');
  payload.observed = Boolean(counted && (g.net?.authoritative ? !mine.painted && !mine.guards : cloth?.observed));
  if (g.net?.patrol) {
    const { post, lead, calls, qualified } = g.net.patrol;
    payload.patrol = { post: post + 1, seconds: lead.onDuty, guards: lead.guards, calls, qualified };
  }
  if (g.net?.swatch?.done) payload.swatch = { name: g.net.swatch.done.name, rounds: g.net.swatch.rounds };
  payload.order = g.teamsVariant === 'order' ? g.teamsOrder : null;
  if (payload.pattern && cloth?.thumb) {
    const score = patternScore(cloth.thumb, payload.pattern);
    if (payload.patternResult) payload.patternResult = { ...score, ratio: payload.patternResult.ratio };
    payload.stitches = stitchCounts(cloth.thumb, score);
    if (g.duet) payload.duet = { cleared: g.net.weave?.cleared || 0, quota: Math.ceil(score.target / 4) };
  }
  const first = counted && payload.mode === 'brawl' && players.length > 1 && mine.area > 0 &&
    players.every(p => p.i === mine.i || p.area < mine.area);
  payload.matchMedals = first ? DYE_MAPS.computeMatchMedals({ paintedTiles: mine.area }) : [];
  payload.ultraSignalsClaimed = counted ? (g.net?.skills?.session.match.ultraSignalsClaimed || g.match?.ultraSignalsClaimed || 0) : 0;
  const stored = counted && cloth?.id && S.dye?.clothsList?.find(c => c.id === cloth.id && c.thumb === cloth.thumb);
  if (stored) {
    g.studioCloth = stored.id;
    payload.studio = true;
    const colors = clothColors(stored.thumb).slice(1);
    const largest = Math.max(...colors);
    if (largest > 0) payload.couturePaletteReward = DYE_MAPS.couturePaletteReward({ dominantColor: colors.indexOf(largest) + 1 });
  }
  const choice = await openDyeResult(g.ui, payload);
  const result = choice === 'studio' && g.studioCloth ? 'studio' : choice === 'again' ? 'again' : 'exit';
  g._resolve?.(result);
}
