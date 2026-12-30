// 奇想染坊 · 对局视图（单机：1 名真人 + AI 对手；公开联机：2–8人独立HTTP房间，服务器模拟与终局判定）
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { account } from '../../core/account.js';
import { S, bus, addCoins, stat, save, flushSave, checkAch, checkQuest } from '../../core/state.js';
import { collectDyeCloth, dyeContributed, legacyBrawlContribution, settleDyeResult } from '../../shared/dye-settlement.js';
import { activeSupplyChain, recordSupplyChain } from '../../shared/shops.js';
import { DECO } from '../../data.js';
import { wait } from '../../core/util.js';
import { disposeSceneResources } from '../../core/kit.js';
import { parseDyeMessage } from '../../shared/dye-protocol.js';
import { DyeField } from './dye-field.js';
import { TERRAIN_LAYOUTS } from '../../shared/dye-terrain.js';
import {
  FIELD, MATCH, TOOLS, phaseAt, dyeFinale, createMatchState, createPlayer, stepPlayer, makeStroke, applyStroke, applyCatchUp, tallyArea, ranking, brawlStanding,
  eventSchedule, applyEventGrid, EVENTS, botThink, makeRng, hash32, patternScore, compressThumb, BOT_LEVELS, SKILL, createDyeState,
  CLOTH_LIMIT, dailyPattern, PATTERNS, THUMB, catPawPoints, stepWorkshop, machineOpenFor, DYE_MODES, DYE_MAPS, DYE_COLLECTION_REWARDS,
  canyonWaypoint, canyonBlocks, clearOfCanyon,
  DEFENSE_DIFFICULTY, defenseDifficultyOf, defenseGoalText, PATTERN_TOOLS, patternRole, roleAllows, patternMode,
  patternGoal, patternStopHint, patternContribution, patternCopy, patternById,
} from '../../shared/dye.js';
import { TEAMS_ORDER_VARIANT, teamRoleOf, teamsVariantOf, teamOf, teamTotals, teamScores, teamWinner, orderZoneTotals, spawnForTeam, teamsMarkRecord, botTeamThink } from '../../shared/dye-teams.js';
import { nearestStitch, stitchAim, stitchCounts } from '../../shared/dye-stitches.js';
import {
  dayKey, prepareDyeLoad, buildDyeHud, runDyeCountdown, askDyeQuit, pingDye, showDyePing, sendDyeChat,
  addDyeCharge, useDyeSurge, pickDyeTool, castDyeStamp, applyDyeStampCast, onDyeLost, hintDyeInk, drainDyeFx,
  updateDyeItemFeel, onDyeItemPicked, onDyeBlast, updateDyeZipFeel, updateDyeTaskFeel, updateDyeMechHint,
  stepLocalWorkshopFeel, tickLocalHud, syncRoomFeel, syncRoomPlayersAndPools, syncRoomHudAndEvents, stepRoomFeelAndInterp,
  buildDyeAdvice, buildDyeEventTally, presentDyeResult,
} from './dye-feel-and-hud.js';

const BOT_NAMES = ['大喵', '小桃', '七弦'];
const BOT_COLORS = [2, 3, 4];
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class DyeGame {
  constructor(game, opts = {}) {
    this.game = game; this.source = S; this.ui = game.ui;
    this.mode = Object.hasOwn(DYE_MODES, opts.mode) ? opts.mode : 'brawl';
    this.defenseDifficulty = this.mode === 'defense' && Object.hasOwn(DEFENSE_DIFFICULTY, opts.defenseDifficulty || '')
      ? opts.defenseDifficulty : 'standard';
    this.net = opts.net || null; this.role = opts.role || null;
    this.seed = (opts.seed | 0) >>> 0 || (Date.now() & 0x7fffffff);
    this.localIndex = this.net?.authoritative ? this.net.localIndex : this.role === 'guest' ? 2 : 1;
    this.bots = this.net ? 0 : Math.max(0, Math.min(3, opts.bots ?? 2));
    this.botLevel = Object.hasOwn(BOT_LEVELS, opts.botLevel || '') ? opts.botLevel : (Object.hasOwn(BOT_LEVELS, S.dye?.botLevel || '') ? S.dye.botLevel : 'normal');
    this.surge = { charge: 0 };
    this.terrainLayout = (this.net && !this.net.local) ? 'forked' : Object.hasOwn(TERRAIN_LAYOUTS, opts.terrainLayout || '') ? opts.terrainLayout : (Object.hasOwn(TERRAIN_LAYOUTS, S.dye?.terrainLayout || '') ? S.dye.terrainLayout : 'forked');
    this.mapTheme = Object.hasOwn(DYE_MAPS, opts.mapTheme || '') ? opts.mapTheme : 'canyon';
    this.machineOpenAtOpt = Number.isFinite(opts.machineOpenAt) ? opts.machineOpenAt : null;
    this.surgeUntil = 0; this.dead = false; this.paused = false; this.finished = false;
    this.state = 'intro'; this.time = 0; this.now = 0;
    this.duration = opts.duration || (this.mode === 'pattern' ? 120 : MATCH.duration);
    this.teamsRole = this.mode === 'teams' ? teamRoleOf(opts.role || S.dye?.teamsRole || 'spread').id : 'spread';
    const variant = this.net ? (this.net.local ? this.net.variant : 'classic') : opts.variant || S.dye?.teamsVariant;
    this.teamsVariant = this.mode === 'teams' ? teamsVariantOf(variant).id : null;
    if (this.mode === 'teams' && this.teamsVariant === 'order' && !opts.duration) this.duration = teamsVariantOf('order').duration;
    this.teamsRound = Math.max(0, Math.trunc(Number(S.dye?.teamsRounds) || 0));
    this.pattern = this.mode === 'pattern' ? (opts.pattern ? patternById(opts.pattern.id || opts.pattern) : (PATTERNS[this.net?.state?.pattern] || dailyPattern(dayKey()))) : null;
    this.patternDay = this.net?.state?.day || dayKey();
    const patternRule = this.net ? (this.net.local ? this.net.patternMode : 'challenge') : opts.patternMode || S.dye?.patternMode;
    this.patternMode = this.mode === 'pattern' ? patternMode(patternRule).id : null;
    this.patternReward = this.mode === 'pattern' ? patternMode(this.patternMode).reward : true;
    this.patternTool = this.mode === 'pattern' ? (PATTERN_TOOLS[opts.patternTool] ? opts.patternTool : 'spray') : null;
    const division = this.net ? this.net.local && this.net.patternRole : opts.patternRole || S.dye?.patternRole;
    this.patternRole = this.mode === 'pattern' ? patternRole(division).id : 'free';
    this.patternEvents = []; this._patternHit = -1;
    if (this.mode === 'pattern') {
      this.pattern = this.pattern ? patternById(this.pattern.id) : dailyPattern(dayKey());
      const modeDef = patternMode(this.patternMode);
      if (modeDef.id === 'practice') this.duration = Math.max(60, modeDef.seconds || 120);
      else this.duration = modeDef.seconds || this.duration;
    }
    this.field = null; this.hud = null; this.input = null;
    this.effects = { wind: 0, buttons: 0 };
    this.lifted = false; this.scheduled = []; this.sentAt = 0;
    this.remoteTargets = new Map();
    this.stampOpen = false; this.scoreClock = 0; this.mapClock = 0; this.hudClock = 0; this.tactical = false;
    this.covered = new Set();
    this.counts = new Int32Array(MATCH.maxPlayers + 1);
    this._resolve = null; this._runPromise = null;
    this._build(opts);
  }

  // —— 场景与状态 ——
  _build(opts) {
    this.scene = (this.field = new DyeField({ mapTheme: this.mapTheme })).scene;
    this.camera = this.field.camera; this.baseFov = this.field.baseFov; this.refAspect = this.field.refAspect;
    this.post = { tilt: 2.2, vig: 0.2, bloom: 0.2, focus: 0.52 };
    this.dynFps = false;
    const players = [];
    if (this.net) {
      const list = Array.isArray(opts.players) && opts.players.length ? opts.players : [{ i: 1, n: this._myName(), b: 0 }, { i: 2, n: this.net.peerName || '朋友', b: 0 }];
      for (const p of list) players.push(createPlayer(p.i, p.n, { isBot: !!p.b, x: 20 + p.i * 6, z: 12 + (p.i % 2) * 8, a: 0 }));
      if (!players.some((p) => p.i === this.localIndex)) players.push(createPlayer(this.localIndex, this._myName(), { x: 22, z: 22 }));
    } else {
      players.push(createPlayer(1, this._myName(), { x: FIELD.cols * 0.3, z: FIELD.rows / 2, a: 0 }));
      for (let k = 0; k < this.bots; k++) {
        const i = BOT_COLORS[k] || (3 + k);
        players.push(createPlayer(i, BOT_NAMES[k] || `小镇居民${k + 1}`, { isBot: true, x: FIELD.cols * 0.7, z: FIELD.rows / 2 + (k - 1) * 7, a: Math.PI }));
      }
    }
    this.match = createMatchState({
      players, seed: this.seed, duration: this.duration, mode: this.mode, defenseDifficulty: this.defenseDifficulty,
      layout: this.terrainLayout, mapTheme: this.mapTheme, machineOpenAt: this.machineOpenAtOpt ?? machineOpenFor(this.duration),
    });
    this.field.setFlat?.(this.match.layout === 'flat');
    this.field.setMapTheme?.(this.mapTheme);
    this.me = this.match.players.find((p) => p.i === this.localIndex) || this.match.players[0];
    if (this.mode === 'teams') {
      if (this.net) {
        this.match.players.forEach((p, idx) => { if (!teamOf(p)) p.team = idx % 2 === 0 ? 1 : 2; });
      } else {
        this.match.players.forEach((p) => { p.team = p.i === this.localIndex ? 1 : (p.i % 2 === 0 ? 2 : 1); });
        for (const team of [1, 2]) {
          this.match.players.filter((p) => teamOf(p) === team).forEach((p, idx) => {
            const spawn = spawnForTeam(team, idx, this.teamsRound);
            p.x = spawn.x; p.z = spawn.z; p.a = spawn.a;
          });
        }
      }
      this.match.effect.teams = Object.fromEntries(this.match.players.map((p) => [p.i, p.team]));
    }
    this.field.localIndex = this.me.i;
    for (const p of this.match.players) {
      const outfit = p.i === this.localIndex ? { ...S.outfit } : this.net?.playerOutfit?.(p.i) || this.net?.peer?.outfit;
      const fabric = p.i === this.localIndex ? S.dye?.dressPrints?.[S.outfit.dress]?.thumb : this.net?.playerFabric?.(p.i);
      this.field.ensureAvatar(p.i, outfit, p.isBot ? p.i : undefined, fabric);
    }
    if (this.pattern) this.field.setPattern?.(this.pattern, this.net?.local);
    if (this.teamsVariant === 'order') this.field.setOrders(TEAMS_ORDER_VARIANT.zones);
    this.scheduled = (this.net?.authoritative || this.role === 'guest' || this.mode === 'pattern') ? [] : eventSchedule(this.seed, this.duration).filter((e) => e.at < this.duration);
  }

  _myName() { return (account.profile?.username || '暖暖').slice(0, 12); }
  prepareLoad() { return prepareDyeLoad(this); }
  _closeLoader() { if (!this.loader) return; this.loader.close(); this.loader = null; }

  // —— 入口 ——
  run() {
    if (this._runPromise) return this._runPromise;
    this._runPromise = new Promise((resolve) => { this._resolve = resolve; });
    return this._runPromise;
  }
  onEnter() {
    this.ui?.floats?.replaceChildren?.(); audio.startMusic('dye'); this._buildHud();
    // 头两局大乱斗：开场先说清最基本的三件事（怎么走、怎么染、怎么算赢）。染坊的教程只在「玩法说明」里，
    // 快速开局的新手面对的是一屏专有名词，却没人告诉他按什么键。
    if (this.mode === 'brawl' && (S.dye?.plays || 0) < 2) {
      const touch = app.mobile || globalThis.matchMedia?.('(pointer: coarse)')?.matches;
      this.hud?.toast(touch ? '左边摇杆移动 · 按住右下「喷！」染色 · 染得最多的人赢' : 'WASD 移动 · 按住鼠标左键喷染 · 染得最多的人赢', 8000, 1);
    }
    if (this.mode === 'teams') {
      const role = teamRoleOf(this.teamsRole);
      this.hud?.toast(`分工：${role.icon} ${role.name} · ${role.hint}（只是开局建议，随时可以换工具）`, 3200);
    }
    if (this.net?.authoritative) { this.handleRoomState(this.net.state); return; }
    if (this.net?.role === 'host') { this._sendStart(); this._netClock = setInterval(() => this._sendClock(), 400); }
    this._countdown();
  }
  _buildHud() { buildDyeHud(this); }
  _countdown() { return runDyeCountdown(this); }

  async _waitWhilePaused(sec) {
    let left = sec;
    while (left > 0 && !this.dead) { if (!this.paused) left -= 1 / 60; await wait(1 / 60); }
    return !this.dead;
  }

  // —— 工具与操作 ——
  _pickTool(id) { pickDyeTool(this, id); }
  _castStamp() { castDyeStamp(this); }
  _applyStampCast(p) { applyDyeStampCast(this, p); }
  _addCharge(cells) { addDyeCharge(this, cells); }
  _surgeOn() { return !!this.surgeUntil && this.now < this.surgeUntil; }
  _useSurge() { useDyeSurge(this); }
  _ping(type) { pingDye(this, type); }
  _showPing(type, by, x, z, name) { showDyePing(this, type, by, x, z, name); }
  sendChat(rawText) { return sendDyeChat(this, rawText); }
  _advice(rank, mine) { return buildDyeAdvice(this, rank, mine); }
  _eventTally() { return buildDyeEventTally(this); }

  _toggleTactical() { if (this.dead) return; this.tactical = !this.tactical; audio.sfx('tab'); this.hud?.setTactical(this.tactical); }
  _toggleTrial() {
    if (this.dead || this.state !== 'intro') return;
    if (this.trial) { this._endTrial(); return; }
    this.trial = true; this.trialT = 10;
    this.hud?.toast('试用开始：10 秒自由喷染，按 1/2/3 换工具，再按 T 结束', 3000);
  }
  _endTrial() {
    if (!this.trial) return;
    this.trial = false; this.trialT = 0;
    const grid = this.match.grid;
    if (grid?.own) grid.own.fill(0);
    if (grid?.stamp) grid.stamp.fill(0);
    if (grid) grid.version++;
    if (Array.isArray(this.match.fx)) this.match.fx.length = 0;
    this._refreshScores();
    this.hud?.toast('试用结束 · 布料已重置，正式开染', 2400);
  }
  _askQuit() { return askDyeQuit(this); }

  // —— 每帧 ——
  _uiBlocked() {
    if (this.ui?.modals > 0) return true;
    const doc = globalThis.document;
    return !!doc?.querySelector?.('.ig-chat-drawer:not(.hide), [data-ig-chat-drawer]:not(.hide)');
  }

  update(dt) {
    if (this._uiBlocked()) { this.input?.clearAll?.(); return; }
    if (this.net?.authoritative) { this._updateRoom(dt); return; }
    if (this.dead || this.paused) return;
    this.now += dt;
    if (this.trial) {
      this.trialT -= dt;
      if (this.trialT <= 0) { this._endTrial(); return; }
    }
    if (this.state !== 'play' && !this.trial) { this.field.update(dt, this.match, this.me); return; }
    this.time = Math.min(this.duration, this.time + dt);
    const st = this.match;
    st.time = this.time;
    this._updateEffects();
    const phase = phaseAt(this.time, this.duration);
    if (phase.id !== this._phase?.id) {
      this._phase = phase;
      this.hud?.setPhase(this.mode === 'pattern' ? { id: 'pattern', name: '合作印花', hint: '把布染成今天的图案' } : phase);
      if (dyeFinale(this.mode, this.time, this.duration)) {
        this.stampOpen = true; this.hud?.setStampVisible(true);
        this.hud?.toast('染色狂欢！墨水补给加快，巨型印章出现', 3200);
      }
    }
    for (const p of st.players) {
      if (p.i === this.me.i) {
        this.input.apply(p);
        this._applyStampCast(p);
        stepPlayer(st.grid, p, dt, st.effect);
        applyCatchUp(st, p, dt);
        if (p.input.paint && p.input.aim) p.a = p.input.aim.a;
        if (p.input.paint) this._tryPaint(p);
      } else if (p.isBot) {
        if (this.mode === 'pattern') this._patternBot(p, dt);
        else if (this.mode === 'teams') botTeamThink(st, p, dt, this._botRng(p), this.botLevel);
        else botThink(st, p, dt, this._botRng(p), this.botLevel);
        stepPlayer(st.grid, p, dt, st.effect);
        applyCatchUp(st, p, dt);
        if (p.input.paint) this._tryPaint(p);
      } else {
        const target = this.remoteTargets.get(p.i);
        if (target) {
          const k = Math.min(1, dt * 10);
          p.x += (target.x - p.x) * k;
          p.z += (target.z - p.z) * k;
          let da = target.a - p.a;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          p.a = wrapAngle(p.a + da * k);
          p.tool = target.tool || p.tool;
          p.mess = target.mess ? MATCH.messTime : 0;
        }
      }
    }
    stepWorkshop(st, dt);
    stepLocalWorkshopFeel(this, dt);
    this._tickEvents();
    if (this.net?.connected && this.now - this.sentAt > 0.1) {
      this.sentAt = this.now;
      this.net.send({ t: 'pose', p: this.me.i, x: this.me.x, z: this.me.z, a: this.me.a, tool: this.me.tool, mess: this.me.mess > 0 });
    }
    tickLocalHud(this, dt);
    if (this.time >= this.duration) {
      if (this.net && this.role === 'guest') {
        this.input?.detach();
        this.hud?.toast('正在核对最终布料…', 2000);
        this.state = 'waiting-result';
        this._resultDeadline = setTimeout(() => { if (!this.finished) this._finish('cancelled'); }, 10000);
      } else this._finish('time');
    }
    this.field.update(dt, st, this.me);
    if (this.tactical) this._tacticalCamera();
  }

  _botRng(p) { return (p._rng ||= makeRng(hash32(this.seed + p.i * 7919))); }
  _patternPoints() {
    if (!this.patternPoints) {
      this.patternPoints = (this.pattern?.cells || []).map(([bx, bz]) => ({
        bx, bz, index: bz * THUMB.cols + bx,
        x: (bx + .5) * FIELD.cols / THUMB.cols, z: (bz + .5) * FIELD.rows / THUMB.rows,
      }));
    }
    return this.patternPoints;
  }
  _ownerAt(x, z) {
    const gx = Math.floor(x), gz = Math.floor(z);
    if (gx < 0 || gz < 0 || gx >= FIELD.cols || gz >= FIELD.rows) return -1;
    return this.match.grid.own[gz * FIELD.cols + gx];
  }
  _patternBot(p, dt) {
    const { grid, effect } = this.match;
    const b = (p.bot ||= { think: 0, goal: null });
    b.think -= dt;
    if (b.think <= 0 || b.version !== grid.version) {
      b.think = 0.7;
      b.version = grid.version;
      const thumb = compressThumb(grid);
      b.goal = nearestStitch(this._patternPoints().filter(c => thumb[c.index] === '0'), p);
      p.tool = 'spray';
    }
    const aim = stitchAim(grid, b.goal);
    if (!aim) { p.input.mx = p.input.mz = 0; p.input.paint = false; p.input.aim = null; return p.input; }
    // 格心染过后仍可能缺色。逐点补染，裂谷上的缺口从岸边瞄准。
    const goal = canyonBlocks(aim.x, aim.z, effect) ? { x: aim.x, z: clearOfCanyon(aim.x, aim.z) } : aim;
    const via = canyonWaypoint(p, goal, effect), next = via || goal;
    const wx = next.x - p.x, wz = next.z - p.z, wd = Math.hypot(wx, wz);
    const dx = aim.x - p.x, dz = aim.z - p.z, dist = Math.hypot(dx, dz);
    p.input.mx = wd > 1.2 ? wx / wd : via ? wx / Math.max(wd, 0.001) : 0;
    p.input.mz = wd > 1.2 ? wz / wd : via ? wz / Math.max(wd, 0.001) : 0;
    p.input.aim = dist > 0.4 ? { a: Math.atan2(dz, dx), d: dist } : { a: p.a, d: 0.5 };
    if (dist > 0.4) p.a = Math.atan2(dz, dx);
    p.input.paint = !via && dist < (goal === aim ? 1.8 : 2.6);
    return p.input;
  }

  _tryPaint(p) {
    if (this.net?.authoritative) return;
    if (this.paused || (this.state !== 'play' && !this.trial)) return;
    if (this.mode === 'pattern' && p.i === this.me.i) {
      if (this.patternTool === 'eraser') { this._tryErase(p); return; }
      if (!roleAllows(this.patternRole, p.x)) {
        if (this.now - (this._roleHintAt ?? -9) > 2.5) {
          this._roleHintAt = this.now;
          this.hud?.toast(`这半边交给居民了，你负责${patternRole(this.patternRole).name}`, 2000);
        }
        return;
      }
    }
    const tool = TOOLS[p.tool];
    if (!tool || (p.tool === 'stamp' ? p.stampCd > 0 : p.cooldown > 0)) return;
    if (tool.ink > 0 && p.ink < tool.ink && !(p.starUntil > this.time)) {
      if (this.trial && p.i === this.me.i) p.ink = MATCH.inkMax;
      else { if (p.i === this.me.i) this._inkHint(); return; }
    }
    const stroke = makeStroke(this.match, p);
    if (!stroke) return;
    if (this.mode === 'pattern' && this.patternTool === 'brush') stroke.d = Math.max(0.5, stroke.d * PATTERN_TOOLS.brush.radius);
    const surgeOn = this._surgeOn() && p.i === this.me.i && !this.net;
    if (surgeOn) {
      stroke.d = Math.round(Math.max(0.5, stroke.d * SKILL.rangeMul) * 4) / 4;
      p.ink = Math.min(MATCH.inkMax, p.ink + (TOOLS[p.tool]?.ink || 0) * SKILL.inkBack);
      p.cooldown *= SKILL.cooldownMul;
    }
    const result = applyStroke(this.match, stroke);
    if (p.i === this.me.i && result.changed) this._addCharge(result.changed);
    if (p.i === this.me.i) for (const c of result.taken) if (c !== this.me.i) this.covered.add(c);
    const mineLost = result.lostAt?.[this.me.i];
    if (mineLost?.n) this.lostTotal = (this.lostTotal || 0) + mineLost.n;
    if (mineLost && mineLost.n >= 6) {
      this._onLost({ by: stroke.p, n: mineLost.n, x: mineLost.sx / mineLost.n, z: mineLost.sz / mineLost.n });
    }
    if (this.net?.connected && p.i === this.me.i) {
      if (!this.net.send({ t: 'stroke', stroke })) {
        this.netDrops = (this.netDrops || 0) + 1;
        if (this.netDrops === 3 || this.netDrops % 40 === 0) this.hud?.toast('网络有点不稳，刚才几笔可能没同步给朋友', 2400);
      }
    }
    if (stroke.t === 'bubble') this.field.launchBubble(p, stroke);
    else if (result.changed) {
      this.field.pop(stroke.x + Math.cos(stroke.a) * 1.6, stroke.z + Math.sin(stroke.a) * 1.6, TOOLS[stroke.t].dotR, p.i);
      if (p.i === this.me.i && (surgeOn || result.changed >= 6)) {
        this.field.pop(stroke.x + Math.cos(stroke.a) * 2.35, stroke.z + Math.sin(stroke.a) * 2.35, TOOLS[stroke.t].dotR * 1.22, p.i);
      }
    }
    if (result.changed) audio.sfx('pop', Math.min(8, result.changed / 6));
    if (this.trial && p.i === this.me.i && result.changed && this.now - (this._trialAt ?? -9) > 0.7) {
      this._trialAt = this.now;
      const t2 = TOOLS[stroke.t];
      this.hud?.toast(`试用 · ${t2.name}：这一笔 ${result.changed} 格 · 染料 ${t2.ink}`, 1300);
    }
    if (result.hits.length && result.hits.includes(this.me.i)) {
      audio.sfx('miss');
      this.hud?.toast(`${this._nameOf(stroke.p)}把你的脸糊成了小花猫`, 1600);
    }
    if (this.mode === 'pattern') this._patternCount(p, result);
  }

  _tryErase(p) {
    if (p.cooldown > 0) return;
    const tool = PATTERN_TOOLS.eraser;
    if (p.ink < tool.ink) { if (p.i === this.me.i) this._inkHint(); return; }
    const aim = p.input?.aim;
    const a = aim?.a ?? p.a;
    const d = Math.max(0.6, Math.min(3, aim?.d ?? 1.6));
    const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
    const r = tool.radius, grid = this.match.grid;
    let erased = 0;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(FIELD.cols - 1, Math.ceil(cx + r));
    const z0 = Math.max(0, Math.floor(cz - r)), z1 = Math.min(FIELD.rows - 1, Math.ceil(cz + r));
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      if (Math.hypot(gx + 0.5 - cx, gz + 0.5 - cz) > r) continue;
      const i = gz * FIELD.cols + gx;
      if (grid.own[i] !== p.i) continue;
      grid.own[i] = 0;
      erased++;
    }
    if (!erased) return;
    grid.version = (grid.version || 0) + 1;
    p.ink = Math.max(0, p.ink - tool.ink);
    p.cooldown = 0.2;
    this.patternEvents.push({ p: p.i, kind: 'erase', n: erased, at: this.time });
    this.field?.pop(cx, cz, 0.9, p.i);
    audio.sfx('pop', Math.min(6, erased / 4));
    if (p.i === this.me.i) this.hud?.setObjective(`擦除笔：擦掉自己多涂的 ${erased} 格（只擦自己的）`);
  }

  _patternCount(p, result) {
    if (this.mode !== 'pattern' || !this.pattern || !result?.changed) return;
    const now = patternScore(compressThumb(this.match.grid), this.pattern).hit;
    if (this._patternHit >= 0 && now > this._patternHit) this.patternEvents.push({ p: p.i, kind: 'hit', n: now - this._patternHit, at: this.time });
    this._patternHit = now;
  }

  _mendPattern() {
    const stitch = this.net.mend(this.patternTool);
    if (!stitch) return;
    if (stitch.miss) {
      if (this.now - (this._lastMiss ?? -10) < 2.6) return;
      this._lastMiss = this.now;
      const tip = this.patternTool === 'brush' ? '靠近紫格，按住补色' : '靠近橘色菱形，只擦自己的溢色';
      this.hud.toast(tip, 1300);
      return;
    }
    // 练习可长时间不收笔，按动作聚合而不积累每一个笔点。
    const item = this.patternEvents.find(e => e.kind === stitch.kind && e.p === stitch.p);
    if (item) item.n++;
    else this.patternEvents.push({ p: stitch.p, kind: stitch.kind, n: 1 });
    this.field.pop(stitch.x, stitch.z, .42, stitch.p);
  }

  setPatternTool(id) {
    if (this.mode !== 'pattern' || !PATTERN_TOOLS[id]) return this.patternTool;
    this.patternTool = id;
    const hint = { brush: '按住补紫格，再点细笔收起', eraser: '按住擦橘色菱形，只擦自己涂出的边' };
    this.hud?.toast(hint[id] || '已换回常规工具', 1800);
    return this.patternTool;
  }
  setPatternRole(id) {
    if (this.mode !== 'pattern') return this.patternRole;
    this.patternRole = patternRole(id).id;
    this.hud?.toast(`职责：${patternRole(this.patternRole).name} · ${patternRole(this.patternRole).hint}`, 2600);
    return this.patternRole;
  }

  _onLost(info) { onDyeLost(this, info); }
  _inkHint() { hintDyeInk(this); }
  _nameOf(i) { return this.match.players.find((p) => p.i === i)?.name || '有人'; }
  _drainFx() { drainDyeFx(this); }

  _updateEffects() {
    const st = this.match;
    st.effect = {
      ...st.effect, mapTheme: this.mapTheme, time: this.time,
      wind: this.time < (this.effects.wind || 0),
      buttons: this.time < (this.effects.buttons || 0),
      tailorLift: this.lifted, finale: dyeFinale(this.mode, this.time, this.duration),
    };
  }

  // —— 事件：主机/单人排期，guest 收包 ——
  _tickEvents() {
    if (this.role === 'guest') return;
    while (this.scheduled.length && this.scheduled[0].at <= this.time) {
      const ev = this.scheduled.shift();
      this._applyEvent(ev.id, ev.seed, ev.at);
      if (this.net?.connected) this.net.send({ t: 'event', id: ev.id, at: ev.at, seed: ev.seed });
    }
  }

  _applyEvent(id, seed = 1, at = this.time) {
    const def = EVENTS[id];
    if (!def) return;
    this._eventsSeen ||= new Set();
    const key = `${id}:${seed}:${at}`;
    if (this._eventsSeen.has(key)) return;
    this._eventsSeen.add(key);
    if (id === 'wind') this.effects.wind = at + (def.dur || 9);
    else if (id === 'buttons') this.effects.buttons = at + (def.dur || 5);
    else if (id === 'tailor') {
      this.lifted = true;
      for (const p of this.match.players) if (Math.hypot(p.x - FIELD.cols / 2, p.z - FIELD.rows / 2) < 9) p.bounce = Math.max(p.bounce || 0, MATCH.bounceTime);
      audio.sfx('whoosh');
    } else if (id === 'cat') {
      const before = this.match.grid.version;
      const changed = applyEventGrid(this.match.grid, 'cat', seed, this.match.players, at);
      if (changed) audio.sfx('meow');
      if (this.me.i && this._underPaw(seed)) this._countCat();
      this.match.grid.version = before + 1;
      this._spawnPaws(seed);
    } else if (id === 'fountain') {
      applyEventGrid(this.match.grid, 'fountain', seed, this.match.players, at);
      this.match.grid.version++;
      audio.sfx('water');
    }
    const dur = Math.max(0, Number(def.dur) || 0);
    this.activeEvent = dur > 0 ? { id, def, endAt: this.now + dur } : null;
    this.eventLog = this.eventLog || [];
    this.eventLog.push(id);
    this.hud?.setEvent(`${def.icon} ${def.name}`, id === 'cat' ? 'cat' : '', dur > 0 ? { remain: dur } : null);
    if (id !== 'stamp') this.hud?.toast(`${def.icon} ${def.name}：${def.hint}`, 3000);
    clearTimeout(this._eventTimer);
    this._eventTimer = setTimeout(() => { if (!this.activeEvent) this.hud?.setEvent(''); }, Math.max(3600, dur * 1000));
  }

  _pawPoints(seed) { return catPawPoints(seed); }
  _spawnPaws(seed) { for (const p of this._pawPoints(seed)) this.field.paw(p.x, p.z); }
  _underPaw(seed) {
    for (const p of this._pawPoints(seed)) if (Math.hypot(this.me.x - p.x, this.me.z - p.z) < 2.6) return true;
    return false;
  }
  _countCat() { this.hud?.toast('被大喵踩了个正着！', 1600); }
  _dyeState() {
    if (!S.dye) S.dye = createDyeState();
    return S.dye;
  }

  // —— 战术视角 & 统计 ——
  _tacticalCamera() {
    const cam = this.camera;
    cam.position.set(0.001, 64, 38);
    cam.lookAt(0, 0, 1.0);
  }
  _refreshScores() {
    const r = tallyArea(this.match.grid, this.match.players);
    this.counts = r.counts;
    this.painted = r.painted;
    if (this.duet) return;
    const order = this.teamsVariant === 'order' ? orderZoneTotals(this.match.grid, this.match.players) : null;
    this.hud?.setScores(this.match.players, r.counts, order);
    const total = FIELD.cols * FIELD.rows;
    if (this.mode === 'teams') {
      const myTeam = teamOf(this.me) || 1;
      const totals = teamScores(this.match.players, r.counts, order);
      const mine = totals[myTeam], other = totals[3 - myTeam];
      this.teamsOrder = order;
      this.hud?.setGap(((other - mine) / total) * 100, other > mine, order && Math.abs(mine - other));
    } else if (this.mode === 'brawl' || this.mode === 'defense') {
      const mineN = r.counts[this.me.i] || 0;
      let top = 0;
      for (const p of this.match.players) if (p.i !== this.me.i) top = Math.max(top, r.counts[p.i] || 0);
      this.hud?.setGap(((top - mineN) / total) * 100, top > mineN);
    } else {
      this.hud?.setGap(0, false);
    }
  }

  // —— 联机收包 ——
  handleRoomState(s) {
    if (this.loader) {
      this.loader.setMembers(s.members);
      if (s.phase !== 'loading') this._closeLoader();
    }
    if (this.dead || this.finished || !s || s.round !== this.net?.state?.round) return;
    this.time = this.match.time = s.time;
    this.duration = s.duration;
    if (s.mapTheme && Object.hasOwn(DYE_MAPS, s.mapTheme)) this.mapTheme = s.mapTheme;
    else if (s.effect?.mapTheme && Object.hasOwn(DYE_MAPS, s.effect.mapTheme)) this.mapTheme = s.effect.mapTheme;
    this.match.mapTheme = this.mapTheme;
    this.match.effect = { ...s.effect, mapTheme: s.effect?.mapTheme || this.mapTheme };
    if (this._appliedMapTheme !== this.mapTheme) {
      this._appliedMapTheme = this.mapTheme;
      this.field?.setMapTheme?.(this.mapTheme);
      this.hud?.setMapTheme?.(this.mapTheme);
    }
    this.match.pools = s.flow || [];
    syncRoomFeel(this, s);
    this.paused = s.paused;
    const gridChanged = Boolean(s.grid && s.grid !== this._lastServerGrid);
    if (gridChanged) {
      this._lastServerGrid = s.grid;
      for (let i = 0; i < s.grid.length; i++) this.match.grid.own[i] = Number(s.grid[i]);
      this.match.grid.version++;
    }
    syncRoomPlayersAndPools(this, s, gridChanged);
    syncRoomHudAndEvents(this, s, gridChanged);
    if (s.result) {
      this.authoritativeResult = s.result;
      for (const final of s.result.players) {
        const p = this.match.players.find(p => p.i === final.i);
        if (p) Object.assign(p, { area: final.area, painted: final.painted, messes: final.messes, stamps: final.stamps, cats: final.cats });
      }
      void this._finish('server');
    } else if (s.phase === 'closed') this.handlePeerLeft();
  }

  _updateRoom(dt) {
    if (this.dead) return;
    if (!this.paused) this.now += dt;
    if (this.duet && this.state === 'play' && !this.paused) this.duet.apply();
    this.net.tick?.(dt);
    if (S !== this.source) { if (!this._claiming) this._resolve?.('exit'); return; }
    if (!this.duet && !this.finished && this.state === 'play' && !this.paused) {
      this.input.apply(this.me);
      const aim = this.me.input.aim || (this.me.input.paint && this.net.patrol?.assist());
      this.me.tool = this._desiredTool || this.me.tool;
      this._applyStampCast(this.me);
      const pen = this.mode === 'pattern' && this.net.local && this.patternTool !== 'spray';
      const toolDef = pen ? PATTERN_TOOLS[this.patternTool] : TOOLS[this.me.tool];
      if (this.me.input.paint && this.me.ink < toolDef?.ink && !(this.me.starUntil > this.time)) this._inkHint();
      this._slideClock = (this._slideClock || 0) + dt;
      if (this._slideClock > 0.36) {
        this._slideClock = 0;
        const moving = Math.hypot(this.me.input.mx || 0, this.me.input.mz || 0) > 0.2;
        if (moving && this._ownerAt(this.me.x, this.me.z) === this.me.i) audio.sfx('step');
      }
      if (this.net.skills) this.hud?.setSkill?.(this.net.skills.gauge, SKILL.max, this._surgeOn(), Math.max(0, this.surgeUntil - this.now));
      const valid = this.net.queueInput({
        mx: this.me.input.mx, mz: this.me.input.mz,
        a: wrapAngle(aim?.a ?? this.me.a), ...(Number.isFinite(aim?.d) ? { d: Math.max(0.5, Math.min(16, aim.d)) } : {}),
        tool: this.me.tool, fire: !pen && this.me.input.paint, sprint: this.me.sprint, interact: !!this.me.input.interact, item: !!this.me.input.item,
      });
      if (valid && pen && this.me.input.paint) this._mendPattern();
    }
    stepRoomFeelAndInterp(this, dt, wrapAngle);
  }

  handleNet(msg) {
    if (!msg || this.dead) return false;
    msg = parseDyeMessage(msg, this.role === 'host' ? 'guest' : 'host');
    if (!msg) return false;
    if (msg.round !== this.net?.roundId) return false;
    if (msg.t === 'clock') {
      if (!['play', 'intro'].includes(this.state)) return;
      this.time = this.match.time = msg.at;
      this.paused = msg.paused;
      if (this.paused) audio.pauseMusic(); else audio.resumeMusic();
      return;
    }
    if (msg.t === 'ping') { this._showPing(msg.type, msg.by, msg.x, msg.z, msg.name); return; }
    if (msg.t === 'pause') { this._setNetPause(2, msg.on); return; }
    if (msg.t === 'end') {
      this.net.send({ t: 'ack' });
      if (this.finished) return;
      this.netScores = msg.scores;
      this.netThumb = msg.thumb;
      this.time = this.match.time = msg.at;
      clearTimeout(this._resultDeadline);
      this._finish(msg.reason === 'complete' ? 'net' : 'cancelled');
      return;
    }
    if (this.state !== 'play' && msg.t !== 'end') return false;
    if (msg.t === 'pose') {
      if (msg.p === this.me.i) return;
      this.remoteTargets.set(msg.p, { x: msg.x, z: msg.z, a: msg.a, tool: msg.tool, mess: msg.mess });
    } else if (msg.t === 'stroke') {
      const s = msg.st;
      if (!s || s.p === this.me.i) return false;
      const p = this.match.players.find((q) => q.i === s.p);
      if (!p || s.at > this.time + 2 || (s.t === 'stamp' && !this.stampOpen)) return false;
      p.seenStrokes ||= new Set();
      p.lastStrokeSeq = Math.max(p.lastStrokeSeq || 0, s.s);
      if (p.seenStrokes.has(s.s)) return true;
      if (s.s < p.lastStrokeSeq - 256) return false;
      p.seenStrokes.add(s.s);
      for (const seq of p.seenStrokes) if (seq < p.lastStrokeSeq - 256) p.seenStrokes.delete(seq);
      applyStroke(this.match, s);
      if (p) {
        if (s.t === 'bubble') this.field.launchBubble({ ...p, x: s.x, z: s.z }, s);
        else this.field.pop(s.x + Math.cos(s.a) * 1.6, s.z + Math.sin(s.a) * 1.6, TOOLS[s.t].dotR, s.p);
      }
    } else if (msg.t === 'event') {
      this._applyEvent(msg.id, msg.seed, msg.at);
    }
    return true;
  }

  handlePeerLeft() {
    if (this.dead) return;
    if (this.mode === 'teams') {
      const dye = this._dyeState();
      dye.teamsRecovery = { day: dayKey(), at: Date.now(), round: this.net?.roundId || 0, reason: 'peer-left', note: '回到染坊大厅点「找回联机作品」即可核对；已记录的对局不会重复发奖' };
      save();
      this.hud?.toast('有队友掉线，本局提前结束。奖励保障不变：回染坊大厅点「找回联机作品」继续核对', 4200);
    } else this.hud?.toast('对手离开了染坊，本局提前结束', 2600);
    this._finish('left');
  }

  _sendStart() {
    this.started = true;
    this.net.send({ t: 'start', seed: this.seed, mode: this.mode, players: this.match.players.map((p) => ({ i: p.i, n: p.name, b: 0 })) });
  }
  _sendClock() {
    if (this.dead || this.state !== 'play') return;
    this.net?.send({ t: 'clock', at: this.time, paused: this.paused });
  }
  _setNetPause(player, on) {
    if (this.role !== 'host' || this.state !== 'play') return;
    this._pauseOwners ||= new Set();
    if (on) this._pauseOwners.add(player); else this._pauseOwners.delete(player);
    this.paused = this._pauseOwners.size > 0;
    if (this.paused) audio.pauseMusic(); else audio.resumeMusic();
    this._sendClock();
  }
  pause() {
    if (this.state !== 'play' || this.dead) return false;
    if (this.net?.authoritative) {
      this.paused = true; this.input?.clearTouch(); audio.pauseMusic();
      void this.net.setPaused(true).catch(e => this.hud?.toast(e.message, 2000));
      return true;
    }
    if (this.net) {
      if (this.role === 'host') this._setNetPause(1, true);
      else { this.paused = true; this.net.send({ t: 'pause', on: true }); }
      return true;
    }
    if (this.paused) return false;
    this.paused = true; audio.pauseMusic(); return true;
  }
  resume() {
    if (this.dead) return false;
    if (this.net?.authoritative) {
      void this.net.setPaused(false).catch(e => this.hud?.toast(e.message, 2000));
      audio.resumeMusic(); return true;
    }
    if (this.net) {
      if (this.role === 'host') this._setNetPause(1, false);
      else this.net.send({ t: 'pause', on: false });
      return true;
    }
    if (!this.paused) return false;
    this.paused = false; audio.resumeMusic(); return true;
  }
  resumeAfterSuspension() { return false; }
  isActive() { return this.state === 'play' && !this.paused; }
  onResize(w, h) { this.field?.resize(w, h); }

  // —— 结束与结算 ——
  async _finish(reason) {
    if (this.finished || this.dead) return;
    if (S !== this.source) { this.finished = true; this._resolve?.('exit'); return; }
    const study = this.net?.practice && this.authoritativeResult?.reason === 'practice';
    if (this.net?.authoritative && reason === 'server' && (this.authoritativeResult?.complete || study)) return this._finishServer();
    this.finished = true; this.state = 'over';
    this.input?.detach(); audio.sfx('bell');
    this._refreshScores();
    const guestScores = this.role === 'guest' && reason === 'net' ? this.netScores : null;
    if (guestScores) {
      for (const p of this.match.players) p.area = guestScores[p.i - 1];
      this.counts = Int32Array.from([0, ...guestScores]);
    }
    const rank = ranking(this.match.players), total = FIELD.cols * FIELD.rows;
    const mine = rank.find((p) => p.i === this.me.i) || this.me;
    const share = (mine.area / total) * 100, winner = rank[0];
    const serverPlayer = this.authoritativeResult?.players.find(p => p.i === this.localIndex);
    const standing = this.mode === 'brawl' ? brawlStanding(rank, mine) : null;
    const observed = standing && !legacyBrawlContribution(mine, guestScores);
    let win;
    if (serverPlayer) win = serverPlayer.win;
    else if (standing) win = standing.won && !observed;
    else if (this.mode === 'teams') {
      const order = this.teamsVariant === 'order' ? (this.teamsOrder || orderZoneTotals(this.match.grid, this.match.players)) : null;
      const key = teamWinner(this.match.players, this.counts, order);
      win = key !== 'tie' && (teamOf(this.me) || 1) === (key === 'sakura' ? 1 : 2);
    } else win = winner.i === this.me.i && mine.area > 0 && !rank.some(p => p.i !== mine.i && p.area === mine.area);
    const thumb = this.role === 'guest' && this.netThumb ? this.netThumb : compressThumb(this.match.grid);
    const patternResult = this.mode === 'pattern' ? patternScore(thumb, this.pattern) : null;
    const dye = this._dyeState();
    const alreadyCounted = !!this.authoritativeResult && dye.settledRounds?.includes(this.authoritativeResult.round);
    const eligible = this.net?.authoritative
      ? reason === 'server' && this.authoritativeResult?.complete === true
      : reason === 'time' || reason === 'net';
    const counted = !alreadyCounted && eligible;
    const rainbowNow = counted && !observed && (serverPlayer ? serverPlayer.rainbow : this.covered.size >= 3);
    let coins = 0, cloth = null;
    if (this.net?.connected && !this.net.authoritative && this.role === 'host') {
      this.hud?.toast('正在核对最终布料…', 3000);
      await this.net.sendFinal({ reason: counted ? 'complete' : 'cancelled', at: counted ? this.duration : this.time, thumb, scores: this.match.players.map(p => p.area) });
      if (this.dead || S !== this.source) { this._resolve?.('exit'); return; }
    }
    const patternPractice = this.mode === 'pattern' && !this.patternReward;
    if (counted && patternPractice) this.hud?.toast('练习完成，不领奖励；想拿噗灵与每日达标就去挑战模式', 3600);
    if (counted && !patternPractice) {
      if (this.mode === 'teams') {
        const marks = Array.isArray(dye.teamsMarks) ? dye.teamsMarks : [];
        const totals = teamTotals(this.match.players, this.counts);
        const order = this.teamsVariant === 'order' ? (this.teamsOrder || orderZoneTotals(this.match.grid, this.match.players)) : null;
        dye.teamsMarks = [...marks, teamsMarkRecord({
          round: this.authoritativeResult?.round || (this.teamsRound + 1), day: dayKey(), variant: this.teamsVariant || 'classic',
          sakura: this.match.players.filter((p) => teamOf(p) === 1), sky: this.match.players.filter((p) => teamOf(p) === 2),
          scores: [totals[1], totals[2]], winner: teamWinner(this.match.players, this.counts, order),
        })].slice(-6);
        dye.teamsRounds = this.teamsRound + 1;
        dye.teamsVariant = this.teamsVariant || 'classic';
        dye.teamsRole = this.teamsRole;
      }
      dye.plays++;
      dye.totalArea += mine.area;
      const competitiveWin = win && this.mode === 'brawl';
      if (competitiveWin) { dye.wins++; dye.streak++; dye.bestStreak = Math.max(dye.bestStreak, dye.streak); }
      else if (standing?.lost && !observed) dye.streak = 0;
      dye.cats += mine.cats || 0;
      if (!observed && mine.cats) stat('dye_cats', mine.cats);
      dye.bestArea = Math.max(dye.bestArea, Math.round(share));
      dye.messes += mine.messes || 0;
      dye.stamps += mine.stamps || 0;
      if (rainbowNow) dye.rainbow++;
      const place = rank.findIndex(p => p.i === this.me.i);
      const base = standing?.base ?? ([200, 150, 120, 90][place] || 75);
      const rewardable = !observed && (!standing || rank.length > 1);
      const areaBonus = Math.round(share * 2.2);
      const haloBonus = (this.mode === 'pattern' && this.iridescentHalo) ? 25 : 0;
      const supplyApplied = rewardable && activeSupplyChain(S, 'dye', true);
      let rawCoins = base + areaBonus + (this.mode === 'pattern' ? Math.round((patternResult?.ratio || 0) * 2) : 0) + haloBonus;
      if (supplyApplied) rawCoins += Math.round(rawCoins * (Number(supplyApplied.bonus) || 0));
      if (rewardable) {
        coins = serverPlayer ? serverPlayer.coins : rawCoins;
        if (win || (this.mode === 'pattern' && (patternResult?.ratio || 0) >= 60) || share >= 28) recordSupplyChain(S, 'dye', this.iridescentHalo ? 2 : 1);
        addCoins(coins, 'dye');
      }
      if (!observed) stat('dye_plays');
      stat('dye_area', mine.area);
      if (this.mode === 'pattern') stat('dye_pattern', Math.round(patternResult?.ratio || 0));
      if (competitiveWin) stat('dye_wins');
      if (this.mode === 'pattern' && patternResult) {
        const day = this.patternDay;
        if (dye.daily.day !== day) { dye.daily.day = day; dye.daily.best = 0; dye.daily.cleared = false; }
        dye.daily.best = Math.max(dye.daily.best, patternResult.ratio);
        if (patternResult.ratio >= 60) dye.daily.cleared = true;
      }
      cloth = {
        id: `d${Date.now().toString(36)}${Math.floor(Math.random() * 36).toString(36)}`,
        at: Date.now(), day: dayKey(), thumb, mode: this.mode, ...(observed ? { observed: true } : {}),
        ...(this.authoritativeResult ? { round: this.authoritativeResult.round } : {}),
        players: rank.map((p) => ({ name: p.name, color: p.i, area: p.area })),
        scores: rank.map((p) => p.area),
      };
      if (this.mode === 'pattern' && patternResult) {
        const stats = patternContribution(this.match.players, this.patternEvents);
        cloth.patternStats = stats; cloth.kind = 'challenge';
        const mineStat = stats.find((row) => row.color === this.me.i);
        if (mineStat) this.hud?.toast(`本次你补成 ${mineStat.hit} 个目标格、修掉 ${mineStat.erased} 格误涂`, 3600);
      }
      const wasFull = dye.clothsList.length >= CLOTH_LIMIT;
      if (collectDyeCloth(dye, cloth)) cloth.evicted = wasFull;
      else cloth.uncollected = true;
      if (this.mode === 'pattern' && patternResult && patternGoal(patternResult.ratio)) {
        const copy = patternCopy(cloth, this.pattern);
        collectDyeCloth(dye, copy);
        cloth.copyId = copy.id;
        this.hud?.toast(`已把这次作品存成「${copy.name}」，可以带进自由创作`, 3200);
      }
      if (this.authoritativeResult) {
        dye.settledRounds ||= [];
        dye.settledRounds.push(this.authoritativeResult.round);
        if (dye.settledRounds.length > 64) dye.settledRounds.shift();
      }
    }
    save();
    if (this.authoritativeResult) flushSave();
    await presentDyeResult(this, {
      mode: this.mode, pattern: this.pattern, patternResult,
      eventTally: this._eventTally(), advice: this._advice(rank, mine),
      players: rank, counts: this.counts, total, mine, win, share, coins, cloth,
      reason, counted, alreadyCounted, streak: this.mode === 'brawl' ? dye.streak : 0, best: dye.bestArea, rainbow: rainbowNow, net: !!this.net,
    });
  }

  // —— 局内手感委托与目标条刷新 ——
  _itemFeel() { updateDyeItemFeel(this); }
  _itemPicked(li) { onDyeItemPicked(this, li); }
  _onBlast(b) { onDyeBlast(this, b); }
  _zipFeel() { updateDyeZipFeel(this); }
  _taskFeel() { updateDyeTaskFeel(this); }
  _mechHint() { updateDyeMechHint(this); }

  _machineHint() {
    this._mechHint();
    if (this.mode === 'teams') {
      const totals = teamTotals(this.match.players, this.counts);
      const role = teamRoleOf(this.teamsRole);
      if (this.teamsVariant === 'order') {
        const order = this.teamsOrder || orderZoneTotals(this.match.grid, this.match.players);
        const scores = teamScores(this.match.players, this.counts, order);
        this.hud?.setObjective(`双队抢单 · 樱花队 ${scores[1]} / 晴空队 ${scores[2]} · 订单区 ×1.5`, '双队抢单 · 金圈 ×1.5');
      } else {
        this.hud?.setObjective(`双队抢染 · 樱花队 ${totals[1]}格 / 晴空队 ${totals[2]}格 · 队友不互相捣乱 · 我的分工：${role.name}`, `双队抢染 · ${role.name}`);
      }
    } else if (this.mode === 'defense' && this.match.defense) {
      const d = this.net?.patrol?.session.match.defense || this.match.defense, diff = defenseDifficultyOf(this.match);
      const guard = d.marks?.find(mark => mark.kind === 'guard')?.why || '';
      const rescue = d.rescueCount ? ` · 救回${d.rescueCount}次` : '';
      this.hud?.setObjective(`守护布料 · ${diff.name} · 完整${Math.round(d.integrity)}% · 订单 ${(d.zones || []).join('/')}% · 第${d.wave}波 · 驱散${d.defeated}只 · ${defenseGoalText(d)}${rescue}`, `守护 ${Math.round(d.integrity)}% · ${(d.zones || []).filter(n => n >= 60).length}/3 订单`);
      const hint = this.patrolGuide ? this.patrolGuide.cue() : d.incomingText || guard || '靠近清洁包补完整度，修补点消耗15染料';
      this.hud?.setEvent(hint);
    } else if (this.mode === 'pattern' && this.pattern) {
      if (this._patVer !== this.match.grid.version) {
        this._patVer = this.match.grid.version;
        const thumb = compressThumb(this.match.grid);
        const scored = patternScore(thumb, this.pattern);
        this.field.showMissing(thumb);
        if (this.net?.local && !this.duet) {
          this.field.showOverflow(scored.extraCells, thumb, this.me.i);
          const waiting = this.net.stitches().handoff;
          if (waiting && !this._handoff) this.hud?.toast('居民铺好底色了，剩下的紫格交给你', 2400);
          this._handoff = waiting;
        }
        this._patRatio = scored.ratio; this._patMiss = scored.missingCells.length; this._patExtra = scored.extraCells.length;
        if (this._patRatio >= 82 && !this._iridescentToastShown) {
          this._iridescentToastShown = true;
          this.iridescentHalo = true;
          audio.sfx('sparkle');
          this.field?.pop(this.me.x, this.me.z, 2.6, this.me.i);
          this.hud?.toast('🌈 匹配度达到 82% · 虹彩光晕已点亮', 3000);
        }
      }
      const modeDef = patternMode(this.patternMode);
      const goal = this.patternReward ? patternStopHint(this._patRatio || 0) : '练习中 · 不领奖励，练熟再挑战';
      const phase = this._handoff ? '接力' : '印花';
      const where = this.patternRole === 'free' ? '整张布' : `${patternRole(this.patternRole).name}（另半边交给居民）`;
      if (!roleAllows(this.patternRole, this.me.x)) {
        this.hud?.setObjective(`合作印花 · 这里交给居民，请${this.patternRole === 'left' ? '向左 ←' : '向右 →'} 回到${patternRole(this.patternRole).name}才可落笔`, `印花 · 请回${patternRole(this.patternRole).name}落笔`);
        return;
      }
      this.hud?.setObjective(`合作印花 · 「${this.pattern.name}」 ${this._patRatio || 0}% · ${goal} · 缺${this._patMiss || 0}格/多${this._patExtra || 0}格 · ${where} · ${PATTERN_TOOLS[this.patternTool]?.name || '喷壶'}${modeDef.id === 'practice' ? ' · 练习' : ''}`, `${phase} ${this._patRatio || 0}% · 缺${this._patMiss || 0} 多${this._patExtra || 0}`);
    } else {
      this.hud?.setObjective('');
    }
  }

  async _finishServer() {
    this.finished = true; this.state = 'over'; this._claiming = true;
    this.input?.detach(); audio.sfx('bell');
    this.hud?.toast('正在保存作品与核对奖励…', 6000);
    const result = this.authoritativeResult;
    const beforeRewards = new Set(S.dye?.collectionRewards || []);
    const wasFull = (S.dye?.clothsList?.length || 0) >= CLOTH_LIMIT;
    let receipt = null, pendingMessage = '';
    let supplyApplied = null, supplyProduced = null;
    const patternPractice = this.net?.local && this.mode === 'pattern' && !this.patternReward;
    try {
      if (patternPractice) {
        this.hud?.toast('练习完成，不领奖励；想拿噗灵与每日达标就去挑战模式', 3600);
        receipt = null;
      } else if (this.net.local || this.net.lan) {
        const sm = result.players.find(p => p.i === this.localIndex);
        const active = dyeContributed(this.net.state, sm);
        if (active) supplyApplied = activeSupplyChain(S, 'dye', false);
        const settled = settleDyeResult(S,this.net.state,Date.now(),{ bonus: supplyApplied?.bonus });
        S.coins = settled.data.coins; S.stats = settled.data.stats; S.dye = settled.data.dye; S.decor = settled.data.decor || S.decor;
        if (settled.applied) {
          if (settled.rewards?.length) bus.emit('decorChanged');
          if (supplyApplied) activeSupplyChain(S, 'dye', true);
          if (active && (sm?.win || patternGoal(result.pattern?.ratio) || (sm?.area || 0) / (FIELD.cols * FIELD.rows) >= 0.28)) {
            supplyProduced = recordSupplyChain(S, 'dye', this.iridescentHalo ? 2 : 1);
          }
          if (this.net.local && this.mode === 'teams') {
            const dye0 = this._dyeState();
            const marks = Array.isArray(dye0.teamsMarks) ? dye0.teamsMarks : [];
            const totals = teamTotals(this.match.players, this.counts);
            const order = this.teamsVariant === 'order' ? (this.teamsOrder || orderZoneTotals(this.match.grid, this.match.players)) : null;
            dye0.teamsMarks = [...marks, teamsMarkRecord({
              round: result?.round || (this.teamsRound + 1), day: dayKey(), variant: this.teamsVariant || 'classic',
              sakura: this.match.players.filter((p) => teamOf(p) === 1), sky: this.match.players.filter((p) => teamOf(p) === 2),
              scores: [totals[1], totals[2]], winner: teamWinner(this.match.players, this.counts, order),
            })].slice(-6);
            dye0.teamsRounds = this.teamsRound + 1;
            dye0.teamsVariant = this.teamsVariant || 'classic';
            dye0.teamsRole = this.teamsRole;
          }
          if (this.net.local && this.mode === 'pattern' && result?.pattern) {
            const dye0 = this._dyeState();
            const stored0 = dye0.clothsList.find(c => c.round === result.round);
            if (stored0) {
              const counts = stitchCounts(result.thumb, result.pattern);
              const hits = Object.entries(counts).map(([i, n]) => ({ p: Number(i), kind: 'hit', n }));
              stored0.patternStats = patternContribution(this.match.players, [...hits, ...this.patternEvents]);
              stored0.kind = 'challenge';
              if (active && patternGoal(result.pattern.ratio)) {
                const copy = patternCopy(stored0, this.pattern);
                const swatch = this.net.swatch?.done;
                if (swatch) {
                  copy.thumb = swatch.thumb;
                  copy.name = '创作副本 · ' + swatch.name;
                }
                collectDyeCloth(dye0, copy);
                stored0.copyId = copy.id;
              }
            }
          }
        }
        checkAch(); checkQuest(); save(); flushSave(); this.ui.refreshAll?.();
        receipt = { coins: settled.coins, alreadyRecorded: !settled.applied, idempotent: !settled.applied };
      } else {
        receipt = await account.claimDyeResult(result.round);
        if (receipt?.kind !== 'cancelled') { checkAch(); checkQuest(); save(); this.ui.refreshAll?.(); }
      }
      if (receipt?.kind === 'cancelled') throw new Error('账号已变化，比赛作品仍保留在原账号');
      this.source = S;
    } catch (error) { pendingMessage = error.message || '暂时无法核对，回染坊找回联机作品即可'; }
    finally { this._claiming = false; }
    if (this.dead || S !== this.source) { this._resolve?.('exit'); return; }
    const dye = this._dyeState(), rank = result.players;
    const mine = rank.find(p => p.i === this.localIndex), total = FIELD.cols * FIELD.rows;
    const alreadyCounted = !!receipt && (receipt.idempotent || receipt.alreadyRecorded);
    const counted = !patternPractice && !!receipt && !alreadyCounted;
    const stored = dye.clothsList.find(c => c.round === result.round);
    const cloth = stored ? { ...stored, evicted: counted && wasFull } : { thumb: result.thumb, uncollected: counted };
    await presentDyeResult(this, {
      mode: this.mode, pattern: this.pattern, patternResult: result.pattern,
      eventTally: this._eventTally(), advice: this._advice(rank, mine),
      supplyApplied, supplyProduced,
      players: rank, counts: this.counts, total, mine, win: mine.win, share: mine.area / total * 100,
      coins: receipt && !alreadyCounted ? receipt.coins : 0, cloth,
      reason: 'server', counted, alreadyCounted, pending: !patternPractice && !receipt, pendingMessage,
      defense: result.defense,
      collectionRewards: DYE_COLLECTION_REWARDS.filter(r => !beforeRewards.has(r.id) && dye.collectionRewards?.includes(r.id)).map(r => DECO[r.item].name + '×1'),
      streak: this.mode === 'brawl' ? dye.streak : 0, best: dye.bestArea, rainbow: counted && mine.rainbow, net: !this.net.local,
    });
  }

  onExit() {
    this.ui?.floats?.replaceChildren?.();
    this.hud?.destroy();
    if (this.dead) return;
    this.dead = true;
    clearInterval(this._netClock);
    clearTimeout(this._resultDeadline);
    clearTimeout(this._eventTimer);
    this.input?.detach();
    this.field?.dispose();
    if (this.scene) {
      disposeSceneResources(this.scene);
      this.scene.clear();
      app.renderer?.renderLists?.dispose();
    }
    if (this.net) { this.net.bye('dye-exit'); void this.net.leave(); }
    audio.stopMusic?.();
    this._resolve?.('exit');
  }
}
