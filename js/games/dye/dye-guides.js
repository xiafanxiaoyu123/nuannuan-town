// 本地保卫战和单人印花共用指向。比赛判定和副本进度由本地对局提供，界面只缓存已显示的状态。
import { h } from '../../core/util.js';
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { FIELD, canyonWaypoint, wrinkleHeight } from '../../shared/dye.js';
import { nearestStitch } from '../../shared/dye-stitches.js';

class DyeDirectionGuide {
  constructor(game) {
    this.game = game;
    this.point = game.camera.position.clone();
    this.arrow = h('span', { class: 'dye-stitch-arrow', hidden: true, 'aria-hidden': 'true' }, '➤');
    game.hud.el.append(this.arrow);
  }

  pointTo(goal, tone) {
    const g = this.game, p = g.me, marker = this.arrow;
    const x = (p.x - FIELD.cols / 2) * FIELD.cell, z = (p.z - FIELD.rows / 2) * FIELD.cell;
    const y = wrinkleHeight(p.x, p.z, g.field.wrinkleTime, g.match.effect) + .45;
    const dx = goal.x - p.x, dz = goal.z - p.z, dist = Math.hypot(dx, dz);
    const scale = FIELD.cell / Math.max(1, dist);
    g.camera.updateMatrixWorld();
    const start = app.project(this.point.set(x, y, z), g.camera);
    const end = app.project(this.point.set(x + dx * scale, y, z + dz * scale), g.camera);
    if (start.behind || end.behind) { marker.hidden = true; return; }
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    marker.hidden = false;
    const label = dist < 1.6 ? '◎' : '➤';
    if (marker.textContent !== label) marker.textContent = label;
    if (marker.dataset.tone !== tone) marker.dataset.tone = tone;
    const turn = dist < 1.6 ? 'translateY(1.8em)' : `rotate(${angle.toFixed(2)}rad) translateX(2em)`;
    marker.style.transform = `translate(${Math.round(start.x)}px,${Math.round(start.y)}px) ${turn}`;
  }
}

export class PatrolGuide extends DyeDirectionGuide {
  choose(id) {
    const g = this.game, patrol = g.net.patrol;
    if (g.paused || g.finished || g.state !== 'play') return;
    if (id === 'swap' && patrol.swap()) g.hud.toast(`换防！前往${patrol.home.name} ${patrol.post + 1} 号圈`, 2000);
    if (id === 'call' && patrol.call()) g.hud.toast('居民来帮你守 8 秒，注意他的原岗', 2000);
  }

  cue() {
    const patrol = this.game.net.patrol, d = patrol.session.match.defense;
    const id = patrol.post + 1, ratio = d.zones[patrol.post];
    if (d.integrity < 40) return '拾清洁包，留 15 染料修补';
    if (ratio < 60) return `补${id}号圈 · 还差 ${60 - ratio}%`;
    if (d.incoming) return `第${d.incoming.wave}波 · 先袭${d.incoming.target + 1}号圈`;
    if (patrol.session.time < 7) return patrol.casual ? '按住喷涂 · 自动瞄准' : '守紫圈 · 跟红箭头瞄准';
    return '';
  }

  frame() {
    const g = this.game, patrol = g.net.patrol;
    if (g.finished || g.paused || g.state !== 'play') { this.arrow.hidden = true; return; }
    g.hud.setPatrol(patrol);
    if (this.post !== patrol.post) g.field.showDuty(patrol.post);
    if (this.calls !== patrol.calls && patrol.auto) g.hud.toast('居民来支援了！趁现在补好白边', 2100);
    if (!this.qualified && patrol.qualified) g.hud.toast('守圈已达标，完局就有报酬', 1800);
    this.calls = patrol.calls;
    this.post = patrol.post;
    this.qualified = patrol.qualified;
    const p = g.me, home = patrol.home;
    const away = Math.hypot(home.x - p.x, home.z - p.z) > home.r + 3;
    const target = away ? canyonWaypoint(p, home, g.match.effect) || home : patrol.aimFor(home, patrol.lead);
    if (!target || g.tactical) { this.arrow.hidden = true; return; }
    this.pointTo(target, target.kind ? 'red' : 'purple');
  }
}

export class StitchGuide extends DyeDirectionGuide {
  choose(id) {
    const g = this.game;
    if (g.paused || g.finished || g.state !== 'play') return;
    if (g.net.canWeave()) {
      if (id !== 'brush' || !g.net.toggleWeave()) return;
      g.patternTool = 'spray';
      this.syncWeave();
      return;
    }
    g.setPatternTool(g.patternTool === id ? 'spray' : id);
    g.hud.setPen(g.patternTool);
  }

  syncWeave() {
    const g = this.game, swatch = g.net.swatch;
    const available = Boolean(swatch) || g.net.canWeave();
    if (!swatch && available === this.available) return;
    if (swatch && swatch.target === this.target && swatch.paused === this.paused) return;
    this.available = available;
    g.hud.setWeave(available, swatch);
    if (!swatch) {
      if (available) g.hud.toast('满分！想试新花色，点「换色合绣」', 2400);
      return;
    }
    const { target, paused, done } = swatch;
    const changed = target?.name !== this.target?.name || paused !== this.paused;
    this.target = target;
    this.paused = paused;
    g.field.showMissing(swatch.thumb, target, true);
    if (!target) {
      audio.sfx('sparkle');
      g.hud.setObjective('换色合绣完成', `满分 · 已绣${done.name}`);
      g.hud.toast(g.net.practice ? '试色完成，练习不存布' : '「' + done.name + '」已留在副本，原件不变', 2400);
      return;
    }
    const left = target.sides[0].length;
    const cue = paused ? '合绣已暂停' : left ? '红格 ' + left : '等居民补蓝色';
    g.hud.setObjective('靠近红格按住换色，蓝格交给居民', target.name + ' · ' + cue);
    const stop = g.net.practice ? '合绣暂停，点继续就能接着绣' : '合绣暂停，比赛仍计时';
    if (changed) g.hud.toast(paused ? stop : '靠近红格按住换色，蓝格交给居民', 2100);
  }

  frame() {
    const g = this.game;
    if (g.finished || g.paused || g.state !== 'play') { this.arrow.hidden = true; return; }
    this.syncWeave();
    const sample = g.net.stitches(), swatch = g.net.swatch, p = g.me;
    const erase = g.patternTool === 'eraser';
    const sites = swatch ? swatch.target?.sides[0] : erase ? sample.overflow : sample.sites;
    const site = sites && nearestStitch(sites, p, g.patternRole);
    if (!site || swatch?.paused || g.tactical) { this.arrow.hidden = true; return; }
    const d = Math.hypot(site.x - p.x, site.z - p.z);
    const target = d > 5 ? canyonWaypoint(p, site, g.match.effect) || site : site;
    this.pointTo(target, erase ? 'orange' : swatch ? 'red' : 'purple');
  }
}
