// 离线居民局的本地适配器：与HTTP房间共用DyeSession，不依赖账号或服务器。
import { DyeSession } from '../shared/dye-session.js';
import { DyeLocalSkills } from '../shared/dye-local-skills.js';
import { DefensePatrol, creditGuardStroke, guardQualified } from '../shared/dye-patrol.js';
import { NPCS } from '../shared/residents.js';
import {
  FIELD, botThink, makeRng, DEFENSE_ZONES, canyonWaypoint, canyonBlocks,
  canyonCrossingAt, clearOfCanyon, patternMode, roleAllows,
} from '../shared/dye.js';
import { teamsVariantOf, botTeamThink } from '../shared/dye-teams.js';
import { sampleStitches, nearestStitch, stitchAim, duetStroke, nextWeave, mendStitch, residentHandoff, WeaveSwatch } from '../shared/dye-stitches.js';

// 只给本机三人守圈判定出勤。远程、局域网和旧版单人局继续使用原会话的参与条件。
class LocalGuardSession extends DyeSession {
  finish(reason) {
    if (this.phase === 'play') creditGuardStroke(this.match.players[0], this.time);
    return super.finish(reason);
  }

  contributed(p) {
    return super.contributed(p) && (p.i !== 1 || guardQualified(p));
  }
}

export class DyeLocalClient {
  constructor({
    mode = 'brawl', bots = 2, botLevel = 'normal', defenseDifficulty = 'standard', defensePost = 0, outfit = {}, fabric = null,
    name = '暖暖', layout = 'forked', duration = null, machineOpenAt = null, mapTheme = 'canyon', pattern = null,
    patternMode: patMode = null, patternRole = 'free', variant = null, loadGate = false, color = 1, duet = false,
  } = {}) {
    this.local = true;
    this.authoritative = true;
    this.active = this.connected = true;
    this.role = 'host';
    this.outfit = outfit;
    this.sequence = 0;
    this.handler = () => {};
    this.botLevel = botLevel === 'easy' ? 'easy' : 'normal';
    this.duet = mode === 'pattern' && duet === true;
    this.patternRole = this.duet ? 'free' : patternRole;
    this.variant = variant;
    this.patternMode = patMode;
    this.practice = mode === 'pattern' && patMode === 'practice';

    const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0 || 1;
    const id = 'local_' + Date.now().toString(36) + '_' + seed.toString(36);
    const botCount = this.duet ? 0 : Math.max(0, Math.min(3, bots | 0));
    const seconds = mode === 'pattern' ? patternMode(patMode).seconds : mode === 'teams' ? teamsVariantOf(variant).duration : null;
    // 色号即玩家编号。挑 1 以外的颜色时放宽到 8 个编号位给居民补位。
    const myColor = mode === 'brawl' && Number.isSafeInteger(color) && color >= 1 && color <= 8 ? color : 1;
    const capacity = myColor === 1 ? Math.max(2, botCount + 1) : 8;
    const Room = mode === 'defense' && botCount === 2 ? LocalGuardSession : DyeSession;
    this.session = new Room({
      id, hostId: 'local', seed, capacity, mode, solo: this.practice || (!this.duet && !botCount),
      layout: this.duet ? 'flat' : layout, duration: duration || seconds || null,
      machineOpenAt, mapTheme, defenseDifficulty, loadGate, localVariant: variant,
    });
    const s = this.session;
    s.addPlayer({ id: 'local', name, outfit, fabric, index: myColor });
    this.localIndex = s.members.get('local').i;
    this.botIds = [];
    this.random = makeRng(seed);
    if (this.duet) {
      s.addPlayer({ id: 'partner', name: '同屏伙伴' });
      s.setReady('partner', true);
    }
    for (let n = 0; n < botCount; n++) {
      const bot = 'resident_' + n;
      this.botIds.push(bot);
      s.addPlayer({ id: bot, name: NPCS[n].name });
      s.setReady(bot, true);
    }
    const date = new Date();
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    s.start('local', { mode, day, pattern });
    if (mode === 'brawl' || mode === 'teams') this.skills = new DyeLocalSkills(s, this.player('local'));
    if (s instanceof LocalGuardSession) this.patrol = new DefensePatrol(s, defensePost);
    if (this.duet) {
      const [first, second] = s.match.players;
      first.x = FIELD.cols / 4; first.a = 0;
      second.x = FIELD.cols * 0.75; second.a = Math.PI;
      s.setLoaded('partner');
    } else if (mode === 'pattern' && !roleAllows(this.patternRole, this.player('local').x)) {
      const me = this.player('local');
      const other = s.match.players.find(p => roleAllows(this.patternRole, p.x));
      if (other) for (const key of ['x', 'z', 'a']) [me[key], other[key]] = [other[key], me[key]];
    }
    for (const bot of this.botIds) {
      const p = this.player(bot);
      p.isBot = true;
      p.bot = { goal: null, think: 0 };
      s.setLoaded(bot);
    }
    this.roster = [...s.members.values()].map(m => ({ i: m.i, n: m.name, b: this.botIds.includes(m.id) ? 1 : 0 }));
    this.publish();
  }
  player(id) {
    const seat = this.session.members.get(id).i;
    return this.session.match.players.find(p => p.i === seat);
  }
  playerOutfit(i) { return i === this.localIndex ? this.outfit : undefined; }
  playerFabric(i) { return this.state.members.find(m => m.i === i)?.fabric || null; }
  setHandler(handler) { this.handler = handler; }
  publish() {
    this.state = { protocol: 1, code: '000000', ...this.session.snapshot(), you: { i: this.localIndex, role: 'host' } };
    this.handler({ type: 'state', state: this.state });
  }
  queueInput(input) {
    if (this.duet || typeof input?.fire !== 'boolean') return false;
    if (this.swatch) {
      const ok = this.session.setInput('local', { ...input, fire: false, item: false, interact: false, seq: ++this.sequence });
      if (ok) this.swatch.held = input.fire;
      return ok;
    }
    const fire = input.fire && (this.session.mode !== 'pattern' || roleAllows(this.patternRole, this.player('local').x));
    return this.session.setInput('local', { ...input, fire, seq: ++this.sequence });
  }
  stitches() {
    const { match, pattern } = this.session;
    if (this.patternVersion !== match.grid.version || this.stencil !== pattern) {
      this.sample = sampleStitches(match.grid, pattern);
      if (this.duet) this.weave = nextWeave(this.sample, this.weave?.cleared || 0, this.session.seed);
      else if (this.botIds.length && this.patternRole === 'free') this.sample.handoff = residentHandoff(this.sample, this.localIndex);
      this.patternVersion = match.grid.version;
      this.stencil = pattern;
    }
    return this.sample;
  }
  canWeave() {
    const s = this.session;
    if (this.duet || !this.active || s.mode !== 'pattern' || this.patternRole !== 'free' || !this.botIds.length) return false;
    if (s.phase !== 'play' || s.pauseOwners.size || s.match.pools?.length) return false;
    return this.player('local').painted > 0 && this.stitches().score.ratio === 100;
  }
  toggleWeave() {
    if (!this.canWeave()) return false;
    if (this.swatch) this.swatch.toggle();
    else {
      this.swatch = new WeaveSwatch(this.stitches(), this.session.seed);
      for (const p of this.session.match.players) p.input.paint = false;
    }
    return true;
  }
  mend(mode) {
    const s = this.session;
    if (!this.active || this.duet || this.swatch || s.mode !== 'pattern' || s.phase !== 'play' || s.pauseOwners.size) return null;
    const p = this.player('local');
    if (p.task || p.air || p.ride != null || p.stunUntil > s.time) return null;
    return mendStitch(this.stitches(), s.match, p, mode, this.patternRole);
  }
  queueDuet(controls) {
    const s = this.session;
    if (!this.duet || !this.active || s.phase !== 'play' || s.pauseOwners.size) return;
    this.stitches();
    let reserved = null;
    const seq = ++this.sequence;
    for (const [index, id] of ['local', 'partner'].entries()) {
      const stroke = duetStroke(s.match.grid, this.player(id), this.weave.sides[index], controls[index], reserved);
      s.setInput(id, { seq, ...stroke.input });
      reserved = stroke.target;
    }
  }
  finishPractice() {
    if (!this.practice || !this.active || this.session.phase !== 'play' || this.session.pauseOwners.size) return;
    this.ended = this.session.finish('practice');
    this.publish();
  }
  tick(dt) {
    if (!this.active || this.ended) return;
    const s = this.session;
    if (s.pauseOwners.size) return;
    if (s.phase === 'play') {
      this.skills?.tick();
      this.patrol?.step();
      // 练习不经联机协议或结算。只延长这一局的截止时间，移动、回墨和冷却仍按比赛时钟计算。
      if (this.practice && s.duration - s.time < 1) s.duration += 120;
      for (const id of this.botIds) this.steerResident(id, dt);
      this.swatch?.step(s.match.players, s.time);
    }
    s.advance(Math.max(0, Math.min(0.25, dt)));
    this.publish();
    if (s.phase === 'over') this.ended = true;
  }
  steerResident(id, dt) {
    const s = this.session, m = s.members.get(id), p = this.player(id);
    m.localSeq = (m.localSeq || 0) + 1;
    if (this.patrol) return s.setInput(id, { seq: m.localSeq, ...this.patrol.input(p) });
    const think = s.match.teamOrder ? botTeamThink : botThink;
    think(s.match, p, dt, this.random, this.botLevel);
    let destination = p.bot.goal;
    if (s.mode === 'defense' || s.mode === 'pattern') destination = this.assist(p);
    const theme = s.mapTheme || s.match.effect?.mapTheme || 'canyon';
    if (theme === 'canyon' && !s.match.effect.flat && destination && (p.z - 22) * (destination.z - 22) < 0
        && p.x > 21 && p.x < 43 && !canyonCrossingAt(p.x, s.match.effect) && !p.bot.zipGoal) {
      const via = p.x < 32 ? 20 : 44;
      const align = Math.abs(p.x - via) > 0.6;
      p.input.mx = align ? Math.sign(via - p.x) : 0;
      p.input.mz = align ? 0 : Math.sign(destination.z - p.z);
    }
    if (p.ride != null || p.task?.kind === 'crank' || p.task?.kind === 'hanger') p.input.mx = p.input.mz = 0;
    s.setInput(id, {
      seq: m.localSeq, mx: p.input.mx, mz: p.input.mz, a: p.input.aim?.a ?? p.a, d: p.input.aim?.d,
      tool: p.tool, fire: !!p.input.paint, sprint: false,
      interact: s.mode !== 'pattern' && !!p.input.interact, item: s.mode !== 'pattern' && !!p.input.item,
    });
  }
  residentAim(p) {
    if (this.swatch) return this.swatch.target && !this.swatch.paused ? nearestStitch(this.swatch.target.sides[1], p) : null;
    const { sites, handoff } = this.stitches();
    if (handoff || !sites.length) return null;
    const side = { left: 'right', right: 'left' }[this.patternRole] || 'free';
    const mine = this.player('local');
    const near = side === 'free' && nearestStitch(sites, mine);
    const reserved = near && Math.hypot(near.x - mine.x, near.z - mine.z) < 4.5 ? near.index : null;
    return stitchAim(this.session.match.grid, nearestStitch(sites, p, side, reserved));
  }
  assist(p) {
    const s = this.session, pattern = s.mode === 'pattern';
    const distance = a => Math.hypot(a.x - p.x, a.z - p.z);
    let aim;
    if (pattern) aim = this.residentAim(p);
    else {
      aim = s.match.defense?.enemies?.slice().sort((a, b) => distance(a) - distance(b))[0] || DEFENSE_ZONES[p.i % 3];
    }
    if (!aim) {
      p.input.mx = p.input.mz = 0; p.input.paint = false; p.input.aim = null;
      return null;
    }
    // 峡谷中的格子站到岸边补喷，移动点与落笔点分开。
    const goal = canyonBlocks(aim.x, aim.z, s.match.effect) ? { x: aim.x, z: clearOfCanyon(aim.x, aim.z) } : aim;
    const via = canyonWaypoint(p, goal, s.match.effect), next = via || goal;
    const d = distance(goal), delta = Math.max(via ? 0.001 : 1, distance(next));
    const move = via || d > (pattern ? 0.6 : 3);
    p.input.mx = move ? (next.x - p.x) / delta : 0;
    p.input.mz = move ? (next.z - p.z) / delta : 0;
    p.a = Math.atan2(aim.z - p.z, aim.x - p.x);
    p.input.paint = !this.swatch && d < (pattern ? 1.4 : 9);
    p.input.aim = { a: p.a, d: Math.max(0.5, Math.min(pattern ? (aim === goal ? 1.2 : 2.6) : 9, distance(aim))) };
    p.tool = 'spray';
    return aim;
  }
  async loaded() {this.session.setLoaded('local');this.publish();return {ok:true};}
  async setPaused(on) {this.session.setPaused('local',on);this.publish();}
  async leave(){this.active=this.connected=false;}
  bye(){}
}
