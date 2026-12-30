// 可在 Node 服务端运行的染坊比赛。仅接收按键意图，位置、墨水、笔触和结果都由此判定。
// 认证、HTTP/房间码、持久化和奖励回执由服务层负责；本模块没有 DOM、计时器或存储副作用。
import {
  FIELD, MATCH, TOOLS, dyeFinale, createPlayer, createMatchState, stepPlayer, makeStroke,
  applyStroke, applyCatchUp, tallyArea, ranking, brawlStanding, eventSchedule, applyEventGrid, EVENTS,
  compressThumb, dailyPattern, patternById, patternScore, stepWorkshop, DYE_MODES, DYE_MAPS, DEFENSE_ZONES, paintBlob, defenseCoverage, defenseZoneCoverage, machineOpenFor, blockedByWrinkle,
} from './dye.js';
import { orderZoneTotals, teamScores } from './dye-teams.js';

export const LOAD_TIMEOUT = 20;
const finite = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
const inputKeys = new Set(['seq', 'mx', 'mz', 'a', 'd', 'fire', 'tool', 'sprint', 'interact', 'item']);
const outfitKeys = ['hair', 'dress', 'shoes', 'acc', 'back'];

export class DyeSession {
  // solo/duration/layout/machineOpenAt 只给离线练习局使用；HTTP 房间不传，保持 ≥2 人、标准时长、进阶布。
  constructor({ id, hostId, seed = 1, capacity = 8, mode = 'brawl', solo = false, duration = null, layout = 'forked', machineOpenAt = null, mapTheme = 'canyon', defenseDifficulty = 'standard', loadGate = false, localVariant = null } = {}) {
    if (typeof id !== 'string' || !id || id.length > 64 || typeof hostId !== 'string' || !hostId) throw new Error('无效的染坊房间');
    this.id = id;
    // 打开后开局先进 loading：全员报告加载完才倒数，最多等 LOAD_TIMEOUT 秒，一个人卡住不能拖住全房
    this.loadGate = loadGate === true;
    this.hostId = hostId;
    this.seed = (seed >>> 0) || 1;
    this.capacity = Math.max(2, Math.min(8, capacity | 0));
    this.solo = solo === true;
    this.localOrder = localVariant === 'order' && hostId === 'local';
    this.durationOpt = Number.isFinite(duration) ? Math.max(30, Math.min(MATCH.duration, duration)) : null;
    this.layout = layout === 'flat' ? 'flat' : 'forked';
    this.machineOpenOpt = Number.isFinite(machineOpenAt) ? Math.max(0, machineOpenAt) : null;
    this.mapTheme = Object.hasOwn(DYE_MAPS, mapTheme || '') ? mapTheme : 'canyon';
    this.defenseDifficulty = defenseDifficulty === 'casual' ? 'casual' : 'standard';
    this.mode = Object.hasOwn(DYE_MODES, mode) ? mode : 'brawl';
    this.phase = 'lobby';
    this.members = new Map();
    this.round = 0;
    this.revision = 0;
    this.time = 0;
    this.countdown = 0;
    this.pauseOwners = new Set();
    this.pauseElapsed = 0;
    this.result = null;
  }

  addPlayer({ id, name, outfit = {}, fabric = null, index = null }) {
    if (this.phase !== 'lobby' || this.members.has(id) || this.members.size >= this.capacity ||
        typeof id !== 'string' || !id || id.length > 128 || typeof name !== 'string' || !name.trim() ||
        (fabric!==null&&(typeof fabric!=='string'||!/^[0-8]{192}$/.test(fabric)))) return false;
    const used = new Set([...this.members.values()].map(m => m.i));
    // 色号就是玩家编号（PALETTE[i]）。单机大乱斗里玩家可以挑染料颜色：主机按指定编号入座，其余人从 2 起依次补位
    const wanted = id === this.hostId && Number.isSafeInteger(index) && index >= 1 && index <= this.capacity && !used.has(index) ? index : null;
    let i = wanted ?? (id === this.hostId ? 1 : 2);
    while (used.has(i)) i++;
    if (i > this.capacity || (id !== this.hostId && !this.members.has(this.hostId))) return false;
    const worn = {};
    for (const k of outfitKeys) if (typeof outfit[k] === 'string' && outfit[k].length <= 32) worn[k] = outfit[k];
    this.members.set(id, { id, name: name.trim().slice(0, 12), outfit: worn, fabric, i, team: i % 2 ? 1 : 2, ready: id === this.hostId, inputSeq: 0 });
    this.revision++;
    return true;
  }

  setReady(id, on) {
    const m = this.members.get(id);
    if (!m || this.phase !== 'lobby' || typeof on !== 'boolean') return false;
    if (m.ready === on) return true;
    m.ready = on; this.revision++; return true;
  }

  setTeam(id, team) {
    const m=this.members.get(id);
    if (!m || this.phase!=='lobby' || this.mode!=='teams' || ![1,2].includes(team)) return false;
    m.team=team;for(const member of this.members.values())member.ready=member.id===this.hostId;this.revision++;return true;
  }

  start(id, { mode = 'brawl', day = '', pattern = null } = {}) {
    if (id !== this.hostId || this.phase !== 'lobby' || this.members.size < (this.solo ? 1 : 2) ||
        [...this.members.values()].some(m => !m.ready) || !Object.hasOwn(DYE_MODES,mode)) return false;
    if(mode==='teams') { const a=[...this.members.values()].filter(m=>m.team===1).length,b=this.members.size-a;if(!a||!b||Math.abs(a-b)>1)return false; }
    this.mode = mode;
    if (mode === 'pattern' || mode === 'defense') this.mapTheme = 'canyon';
    this.duration = this.durationOpt || (mode === 'pattern' ? 120 : MATCH.duration);
    this.pattern = mode === 'pattern' ? (pattern ? patternById(pattern.id || pattern) : dailyPattern(day)) : null;
    this.day = day;
    const roster = [...this.members.values()].sort((a, b) => a.i - b.i);
    const players = roster.map((m, j) => {
      const angle = j / roster.length * Math.PI * 2;
      let sx = FIELD.cols / 2 + Math.cos(angle) * 16;
      let sz = FIELD.rows / 2 + Math.sin(angle) * 10;
      const eff = { mapTheme: this.mapTheme || 'canyon', time: 0 };
      const badSpawn = (x, z) => (
        blockedByWrinkle(x, z, 0, eff) ||
        (eff.mapTheme === 'sponge' && (blockedByWrinkle(x, z, 0, { ...eff, velcroMask: 0 }) || blockedByWrinkle(x, z, 0, { ...eff, velcroMask: 63 }))) ||
        (eff.mapTheme === 'ribbon' && x >= 8 && x <= 56 && ((z >= 11.5 && z <= 16.8) || (z >= 27.2 && z <= 32.5)))
      );
      if (badSpawn(sx, sz)) {
        for (const [dx, dz] of [[0, -3.2], [0, 3.2], [3.2, 0], [-3.2, 0], [0, -5.2], [0, 5.2], [3.2, -3.2], [-3.2, 3.2]]) {
          if (!badSpawn(sx + dx, sz + dz)) { sx += dx; sz += dz; break; }
        }
      }
      return createPlayer(m.i, m.name, { x: sx, z: sz,
        a: Math.atan2(Math.sin(angle + Math.PI), Math.cos(angle + Math.PI)), team: mode==='teams'?m.team:['pattern','defense'].includes(mode)?1:0 });
    });
    this.match = createMatchState({ players, seed: this.seed, duration: this.duration, mode, layout: this.layout, machineOpenAt: this.machineOpenOpt ?? machineOpenFor(this.duration), mapTheme: this.mapTheme, defenseDifficulty: this.defenseDifficulty });
    if (mode === 'teams' && this.localOrder) this.match.teamOrder = true;
    this.match.effect.teams=Object.fromEntries(players.map(p=>[p.i,p.team]));
    if(mode==='defense') {for(const [j,zone]of DEFENSE_ZONES.entries())paintBlob(this.match.grid,zone.x,zone.z,zone.r,players[j%players.length].i);stepWorkshop(this.match,0);}
    this.round++;
    this.roundId = `${this.id}:${this.round}`;
    this.phase = this.loadGate ? 'loading' : 'countdown';
    this.loadWait = 0;
    for (const m of this.members.values()) m.loaded = false;
    this.countdown = 3;
    this.events = mode === 'pattern' ? [] : eventSchedule(this.seed, this.duration).filter(e=>mode!=='defense'||!['cat','fountain'].includes(e.id));
    this.recentEvents = [];
    this.windUntil = this.buttonsUntil = 0;
    this.lifted = false;
    this.revision++;
    return true;
  }

  setInput(id, input) {
    const m = this.members.get(id);
    if (!m || this.phase !== 'play' || !input || typeof input !== 'object' ||
        Object.keys(input).some(k => !inputKeys.has(k)) || !Number.isSafeInteger(input.seq) ||
        input.seq <= m.inputSeq || input.seq > 1000000 || !finite(input.mx, -1, 1) || !finite(input.mz, -1, 1) ||
        !finite(input.a, -Math.PI * 2, Math.PI * 2) || !Object.hasOwn(TOOLS, input.tool) ||
        typeof input.fire !== 'boolean' || typeof input.sprint !== 'boolean' ||
        (input.interact !== undefined && typeof input.interact !== 'boolean') ||
        (input.item !== undefined && typeof input.item !== 'boolean') ||
        (input.d !== undefined && !finite(input.d, 0.5, 16)) ||
        (input.tool === 'stamp' && !dyeFinale(this.mode, this.time, this.duration))) return false;
    const p = this.match.players.find(p => p.i === m.i);
    if (!p) return false;
    m.inputSeq = input.seq;
    const len = Math.max(1, Math.hypot(input.mx, input.mz));
    p.input = { mx: input.mx / len, mz: input.mz / len, paint: input.fire, interact: input.interact === true, item: input.item === true,
      aim: { a: input.a, d: input.d } };
    p.tool = input.tool;
    p.sprint = input.sprint;
    m.inputAt = this.time;
    return true;
  }

  // 这个成员的场景备好了。重复上报、已经开始倒数都算成功，弱网重发不应报错。
  setLoaded(id) {
    const m = this.members.get(id);
    if (!m) return false;
    if (this.phase !== 'loading') return true;
    if (!m.loaded) { m.loaded = true; this.revision++; }
    if ([...this.members.values()].every((q) => q.loaded)) { this.phase = 'countdown'; this.revision++; }
    return true;
  }

  setPaused(id, on) {
    if (!this.members.has(id) || this.phase !== 'play' || typeof on !== 'boolean') return false;
    if (this.pauseOwners.has(id) === on) return true;
    if (on) this.pauseOwners.add(id); else this.pauseOwners.delete(id);
    // 暂停前的按住状态不能在恢复后自行喷射。
    for (const p of this.match.players) { p.input.mx = p.input.mz = 0; p.input.paint = p.input.interact = p.input.item = false; p.itemHeld = false; p.sprint = false; }
    if (!this.pauseOwners.size) this.pauseElapsed = 0;
    this.revision++; return true;
  }

  removePlayer(id) {
    if (!this.members.has(id)) return false;
    if (['loading', 'countdown', 'play'].includes(this.phase)) this.finish('disconnected');
    this.members.delete(id);
    if (id === this.hostId && this.phase === 'lobby') this.phase = 'closed';
    this.revision++; return true;
  }

  advance(seconds) {
    if (!finite(seconds, 0, 1)) return false;
    let left = seconds;
    while (left > 0 && ['loading', 'countdown', 'play'].includes(this.phase)) {
      const dt = Math.min(left, 1 / 60); left -= dt;
      if (this.phase === 'loading') {
        this.loadWait += dt;
        if (this.loadWait >= LOAD_TIMEOUT) this.phase = 'countdown';
        continue;
      }
      if (this.phase === 'countdown') {
        this.countdown = Math.max(0, this.countdown - dt);
        if (this.countdown < 1e-8) { this.countdown = 0; this.phase = 'play'; }
        continue;
      }
      if (this.pauseOwners.size) {
        this.pauseElapsed += dt;
        if (this.pauseElapsed >= 45) this.finish('pause-timeout');
        continue;
      }
      this.time = this.match.time = Math.min(this.duration, this.time + dt);
      while (this.events.length && this.events[0].at <= this.time) {
        const e = this.events.shift();
        this.recentEvents.push({ ...e });
        if (this.recentEvents.length > 8) this.recentEvents.shift();
        if (e.id === 'wind') this.windUntil = e.at + EVENTS.wind.dur;
        if (e.id === 'buttons') this.buttonsUntil = e.at + EVENTS.buttons.dur;
        if (e.id === 'tailor') this.lifted = true;
        applyEventGrid(this.match.grid, e.id, e.seed, this.match.players, e.at);
      }
      this.match.effect = { ...this.match.effect, time: this.time, wind: this.time < this.windUntil,
        buttons: this.time < this.buttonsUntil, tailorLift: this.lifted, finale: dyeFinale(this.mode, this.time, this.duration) };
      for (const m of this.members.values()) {
        const p = this.match.players.find(p => p.i === m.i);
        // 断线/丢失输入时最多沿用半秒，不能永远朝一个方向跑和喷。
        if (this.time - (m.inputAt ?? -1) > 0.5) { p.input.mx = p.input.mz = 0; p.input.paint = p.input.interact = p.input.item = false; p.sprint = false; }
        stepPlayer(this.match.grid, p, dt, this.match.effect);
        applyCatchUp(this.match, p, dt);
        if (p.input.paint) {
          p.a = p.input.aim.a;
          const stroke = makeStroke(this.match, p);
          if (stroke) {
            applyStroke(this.match, stroke);
          }
        }
      }
      stepWorkshop(this.match, dt);
      if (this.mode === 'brawl' && this.match.grid.version !== this._deficitVer) {
        this._deficitVer = this.match.grid.version;
        tallyArea(this.match.grid, this.match.players);
        const topArea = Math.max(0, ...this.match.players.map(p => p.area));
        const total = FIELD.cols * FIELD.rows;
        for (const p of this.match.players) p.maxDeficit = Math.max(p.maxDeficit || 0, (topArea - p.area) / total);
      }
      // 表现特效由客户端根据快照生成，服务端不累积不可消费的 FX 队列。
      this.match.fx.length = 0;
      if (this.time >= this.duration - 1e-8) { this.time = this.match.time = this.duration; this.finish('complete'); }
    }
    this.revision++;
    return true;
  }

  contributed(player) {
    return player.painted > 0 || (player.guards || 0) > 0;
  }

  finish(reason) {
    if (this.result || !this.match) return false;
    if (reason === 'complete' && this.time < this.duration) return false;
    if(this.match.defense){this.match.defense.ratio=defenseCoverage(this.match.grid);this.match.defense.zones=defenseZoneCoverage(this.match.grid);}
    tallyArea(this.match.grid, this.match.players);
    const ranked = ranking(this.match.players);
    const thumb = compressThumb(this.match.grid);
    const pattern = this.pattern ? patternScore(thumb, this.pattern) : null;
    const complete = reason === 'complete';
    const total = FIELD.cols * FIELD.rows;
    const order = this.match.teamOrder ? orderZoneTotals(this.match.grid, ranked) : null;
    const teamArea = teamScores(ranked, null, order);
    const teamTied=teamArea[1]===teamArea[2];
    const defense=this.mode==='defense'?{integrity:Math.round(this.match.defense?.integrity||0),ratio:this.match.defense?.ratio||0,zones:[...(this.match.defense?.zones||[0,0,0])],defeated:this.match.defense?.defeated||0,cleared:Math.round(this.match.defense?.integrity||0)>=30&&(this.match.defense?.zones||[0]).every(n=>n>=60)}:null;
    const standings = ranked.map(p => {
      const standing = brawlStanding(ranked, p);
      const tied = this.mode === 'teams' ? teamTied : standing.tied;
      // 没有对手的练习局不计胜负、不发噗灵，避免单人刷“第一名”
      const win = complete && !this.solo && (defense ? defense.cleared : pattern ? pattern.ratio >= 60 : this.mode==='teams'?(!teamTied&&teamArea[p.team]>teamArea[3-p.team]):standing.won);
      const share = p.area / total * 100;
      const active = this.contributed(p);
      const coins = complete && active && !this.solo ? (defense ? 100 + (defense.cleared?200:0) + Math.min(100,defense.defeated*3) : this.mode==='teams'?(win?260:150)+Math.round(share): pattern ? 120 + Math.round(pattern.ratio * 2)
        : standing.base + Math.round(share * 2.2)) : 0;
      const comeback = Boolean(complete && this.mode === 'brawl' && win && active && (p.maxDeficit || 0) >= 0.15);
      const clean = Boolean(complete && this.mode === 'brawl' && active && (p.overwritten || 0) === 0 && share >= 20);
      return { i: p.i, name: p.name, team:p.team||0, area: p.area, win: win && active, tied, coins,
        painted: p.painted, guards:p.guards||0, messes: p.messes, stamps: p.stamps, cats: p.cats || 0,
        rainbow: (p.coveredColors?.size || 0) >= 3, comeback, clean };
    });
    // 保持终局不可变；服务层可重复发送同一回执，但不得重复生成或记账。
    this.result = Object.freeze({ round: this.roundId, mode: this.mode, reason, complete,
      time: this.time, thumb, pattern: pattern ? Object.freeze(pattern) : null, defense: defense ? Object.freeze(defense):null,
      players: Object.freeze(standings.map(Object.freeze)) });
    this.phase = 'over'; this.revision++;
    return true;
  }

  snapshot() {
    if (this.match) tallyArea(this.match.grid, this.match.players);
    return { id: this.id, round: this.roundId || null, revision: this.revision, phase: this.phase,
      capacity: this.capacity, mode: this.mode || 'brawl', mapTheme: this.mapTheme || 'canyon', seed: this.seed,
      pattern: this.pattern?.id || null, day: this.day || '', time: this.time, duration: this.duration || MATCH.duration,
      countdown: this.countdown, paused: this.pauseOwners.size > 0,
      members: [...this.members.values()].map(m => ({ i: m.i, team:m.team, name: m.name, outfit: { ...m.outfit }, fabric:m.fabric, ready: m.ready, loaded: !!m.loaded })),
      defense:this.match?.defense?{integrity:Math.round(this.match.defense.integrity),ratio:this.match.defense.ratio,zones:[...this.match.defense.zones],wave:this.match.defense.wave,defeated:this.match.defense.defeated,repairs:this.match.defense.repairs||0,kitsUsed:this.match.defense.kitsUsed||0,kits:(this.match.defense.kits||[]).map(k=>({id:k.id,x:k.x,z:k.z})),patches:(this.match.defense.patches||[]).map(p=>({id:p.id,x:p.x,z:p.z})),enemies:this.match.defense.enemies.map(e=>({...e}))}:null,
      grid: this.match ? Array.from(this.match.grid.own).join('') : null,
      flow: (this.match?.pools || []).map(p => ({ ...p })),
      items: (this.match?.items || []).map(it => ({ ...it })),
      lastItem: this.match?.lastItem ? { ...this.match.lastItem } : null,
      shots: (this.match?.shots || []).map(q => ({ ...q })),
      blasts: (this.match?.blasts || []).map(b => ({ ...b })),
      effect: this.match ? { ...this.match.effect, ...(this.match.effect.zip ? { zip: { teeth: [...this.match.effect.zip.teeth], sliders: this.match.effect.zip.sliders.map(({ x, dir, by, ready, run }) => ({ x, dir, by, ready, run })) } } : {}), ...(this.match.effect.mech ? { mech: JSON.parse(JSON.stringify(this.match.effect.mech)) } : {}) } : { mapTheme: this.mapTheme || 'canyon', velcroMask: 12 },
      events: (this.recentEvents || []).map(e => ({ ...e })),
      nextEvent: this.events?.length ? { ...this.events[0] } : null,
      players: this.match ? this.match.players.map(p => ({ i: p.i,team:p.team||0, x: p.x, z: p.z, a: p.a, tool: p.tool,
        resting: !!p.resting, submerging: !!p.inkSwim?.submerging, sprinting: !!p.sprinting, stampCd: Math.ceil(p.stampCd * 100) / 100,
        ink: p.ink, mess: p.mess, messBy: p.messBy || 0, bounce: p.bounce, area: p.area, cats: p.cats || 0,
        starUntil: +(p.starUntil || 0).toFixed(2), shieldUntil: +(p.shieldUntil || 0).toFixed(2), stunUntil: +(p.stunUntil || 0).toFixed(2), buttonCd: +(p.buttonCd || 0).toFixed(2),
        item: p.item || null, uses: p.uses || 0, ride: p.ride ?? -1, task: p.task ? { ...p.task } : null, air: p.air ? { ...p.air } : null })) : [], result: this.result };
  }
}
