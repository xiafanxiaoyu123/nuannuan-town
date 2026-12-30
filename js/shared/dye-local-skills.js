// 居民局的主动技能在同一块比赛布面结算。远程与局域网只使用各自已支持的输入。
import { DYE_MAPS, TOOLS, MATCH, SKILL, clothRayEnd, paintLine, paintBlob } from './dye.js';
import { recordPaintCoverage } from './dye-workshop-mech.js';

export class DyeLocalSkills {
  constructor(session, player) {
    this.session = session;
    this.player = player;
    this.player.specialGauge = 0;
    this.bubbles = [];
    this.surgeUntil = 0;
  }

  get gauge() { return this.player.specialGauge; }

  canUse() {
    const s = this.session, p = this.player;
    return s.phase === 'play' && !s.pauseOwners.size && !p.air && p.ride == null && !p.task &&
      !(p.stunUntil > s.time) && Object.hasOwn(DYE_MAPS.toolSkills, p.tool);
  }

  target(distance, offset = 0, arc = false) {
    const p = this.player, a = p.input.aim?.a ?? p.a;
    return clothRayEnd(this.session.match, p.x, p.z, p.x + Math.cos(a + offset) * distance, p.z + Math.sin(a + offset) * distance, arc);
  }

  cast() {
    if (!this.canUse()) return null;
    const p = this.player, s = this.session;
    if (p.activeSkillEffect?.until > s.time) return null;
    const action = DYE_MAPS.triggerToolSkill(p.tool, p, s.time);
    if (!action.ok) return action;
    const fx = action.effect;
    if (fx.kind === 'beam') {
      action.end = this.target(fx.range);
      action.changed = this.line(p, action.end, fx.beamWidth / 2);
    } else if (fx.kind === 'dash') {
      this.tail = { x: p.x, z: p.z };
    } else if (fx.kind === 'bubbles') {
      this.bubbles = fx.angles.map(a => ({ ...this.target(TOOLS.bubble.range, a, true), until: fx.until }));
    }
    return action;
  }

  line(from, to, radius) {
    const s = this.session, p = this.player, lost = {};
    const changed = paintLine(s.match.grid, from.x, from.z, to.x, to.z, radius, p.i, 0, lost);
    recordPaintCoverage(s.match, p.i, changed, lost);
    return changed;
  }

  // 大招与喷泉的共享算法既可用于色号数组也可用于棋盘。只按所有权真正变动的格子计入个人贡献。
  applySpecial(action) {
    const match = this.session.match, before = match.grid.own.slice(), lost = {};
    const result = action();
    if (!result?.ok) return result;
    let changed = 0;
    for (let i = 0; i < before.length; i++) {
      if (before[i] === match.grid.own[i]) continue;
      changed++;
      if (before[i]) lost[before[i]] = (lost[before[i]] || 0) + 1;
    }
    recordPaintCoverage(match, this.player.i, changed, lost);
    return { ...result, changed };
  }

  ultimate() {
    const p = this.player, s = this.session;
    if (!this.canUse() || this.gauge < 100 || this.surgeUntil > s.time) return null;
    const action = this.applySpecial(() => DYE_MAPS.triggerUltimate(p.tool, p, s.match.grid));
    if (!action?.ok) return action;
    this.surgeUntil = s.time + SKILL.duration;
    p.ink = MATCH.inkMax;
    if (action.shieldHp) {
      for (const member of s.match.players) {
        if (member !== p && (!p.team || p.team !== member.team)) continue;
        member.shieldUntil = Math.max(member.shieldUntil || 0, s.time + action.duration);
      }
    }
    return action;
  }

  signalHint() {
    const s = this.session, p = this.player, source = s.match;
    if (source.ultraSignal?.active) return `染色  ${Math.ceil(source.ultraSignal.remainingSec)}秒`;
    if (source.ultraSignalsClaimed >= 2) return '本局已用完';
    if (s.time < 45) return `${Math.ceil(45 - s.time)}秒后开启`;
    const cp = DYE_MAPS.evalControlPoint(s.mapTheme, source), point = cp.controlPoint;
    if (Math.hypot(p.x - point.gridX, p.z - point.gridZ) > 5.2) return '靠近中场';
    if (cp.owner !== (p.team || p.i)) return '先涂中场';
    return '';
  }

  claimSignal() {
    if (!this.canUse() || this.signalHint()) return null;
    const result = this.applySpecial(() => DYE_MAPS.claimUltraSignal(this.session.match, this.player.i));
    this.nextPulse = this.session.time + 1;
    DYE_MAPS.chargeSpecialGauge(this.player, 25);
    return result;
  }

  tick() {
    const s = this.session, p = this.player, now = s.time, effect = p.activeSkillEffect;
    if (now < this.surgeUntil) p.ink = MATCH.inkMax;
    if (effect?.kind === 'dash' && effect.until > now && this.tail) {
      if (this.canUse() && Math.hypot(p.x - this.tail.x, p.z - this.tail.z) <= 7) this.line(this.tail, p, effect.trailWidth / 2);
      this.tail.x = p.x; this.tail.z = p.z;
    }
    if (this.bubbles.length) this.bubbles = this.bubbles.filter(b => {
      const hit = s.match.players.some(q => q !== p && (!p.team || q.team !== p.team) && Math.hypot(q.x - b.x, q.z - b.z) < 1.6);
      if (!hit && b.until > now) return true;
      const lost = {};
      const changed = paintBlob(s.match.grid, b.x, b.z, 2.7, p.i, null, 0, lost);
      recordPaintCoverage(s.match, p.i, changed, lost);
      return false;
    });
    if (s.match.ultraSignal?.active && now >= this.nextPulse) {
      this.applySpecial(() => DYE_MAPS.tickUltraSignalSprinkler(s.match, s.match.grid, 1));
      this.nextPulse += 1;
    }
  }
}
