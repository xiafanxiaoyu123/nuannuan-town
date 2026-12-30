// HTTP 房间快照的浏览器接收边界。丢弃未知字段，不把服务响应原样交给场景。
import { FIELD, TOOLS, PATTERNS, EVENTS, DYE_MODES, DYE_MAPS, ZIP, ITEMS, compressThumb, patternScore, defenseCoverage, defenseZoneCoverage } from './dye.js';
const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
const integer = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const name = v => typeof v === 'string' && v.length > 0 && v.length <= 12;
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
const bad = () => { throw new Error('染坊服务器返回了不完整的比赛状态，请重新进房'); };
const flight = (a) => num(a.x0, 0, FIELD.cols) && num(a.z0, 0, FIELD.rows) && num(a.x1, 0, FIELD.cols) && num(a.z1, 0, FIELD.rows) &&
  num(a.at, 0, 240) && num(a.dur, 0, 3) && num(a.h, 0, 12);
export function readDyeRoom(s) {
  if (!obj(s) || s.protocol !== 1 || typeof s.id !== 'string' || s.id.length > 64 ||
      !/^\d{6}$/.test(s.code) || !integer(s.revision, 0, 1e9) || !integer(s.capacity, 2, 8) ||
      !['lobby', 'loading', 'countdown', 'play', 'over', 'closed'].includes(s.phase) ||
      !Object.hasOwn(DYE_MODES,s.mode) || !integer(s.seed, 1, 0xffffffff) ||
      !num(s.time, 0, 180) || !integer(s.duration, 30, 180) || !num(s.countdown, 0, 3) || typeof s.paused !== 'boolean' ||
      !obj(s.you) || !integer(s.you.i, 1, 8) || !['host', 'guest'].includes(s.you.role) ||
      !Array.isArray(s.members) || s.members.length > 8 || !Array.isArray(s.players) || s.players.length > 8) return bad();
  if (s.round !== null && (typeof s.round !== 'string' || s.round.length > 80)) return bad();
  const members = s.members.map(m => {
    if (!obj(m) || !integer(m.i, 1, 8) || !name(m.name) || typeof m.ready !== 'boolean' || !obj(m.outfit)) return bad();
    const outfit = {};
    for (const cat of ['hair', 'dress', 'shoes', 'acc', 'back']) if (typeof m.outfit[cat] === 'string' && m.outfit[cat].length <= 32) outfit[cat] = m.outfit[cat];
    if(m.team!==undefined&&!integer(m.team,0,2))return bad();
    if(m.fabric!==null&&m.fabric!==undefined&&(typeof m.fabric!=='string'||!/^[0-8]{192}$/.test(m.fabric)))return bad();
    return { i: m.i, team:m.team||0, name: m.name, ready: m.ready, loaded: m.loaded === true, outfit, fabric:m.fabric||null };
  });
  if (new Set(members.map(m => m.i)).size !== members.length || !members.some(m => m.i === s.you.i)) return bad();
  const players = s.players.map(p => {
    if (!obj(p) || !integer(p.i, 1, 8) || !num(p.x, 0, FIELD.cols) || !num(p.z, 0, FIELD.rows) ||
        !num(p.a, -Math.PI * 4, Math.PI * 4) || !Object.hasOwn(TOOLS, p.tool) || !num(p.ink, 0, 100) ||
        !num(p.mess, 0, 10) || !integer(p.messBy, 0, 8) || !integer(p.cats, 0, 1000) ||
        !num(p.bounce, 0, 10) || !integer(p.area, 0, FIELD.cols * FIELD.rows)) return bad();
    if(p.team!==undefined&&!integer(p.team,0,2))return bad();
    if (p.stampCd !== undefined && !num(p.stampCd, 0, TOOLS.stamp.rate)) return bad();
    if (['resting', 'submerging', 'sprinting'].some(k => p[k] !== undefined && typeof p[k] !== 'boolean')) return bad();
    if(p.starUntil!==undefined&&!num(p.starUntil,0,300))return bad();
    if(p.shieldUntil!==undefined&&!num(p.shieldUntil,0,300))return bad();
    if(p.stunUntil!==undefined&&!num(p.stunUntil,0,300))return bad();
    if(p.buttonCd!==undefined&&!num(p.buttonCd,0,300))return bad();
    if(p.item!==undefined&&p.item!==null&&!Object.hasOwn(ITEMS,p.item))return bad();
    if(p.uses!==undefined&&!integer(p.uses,0,9))return bad();
    if(p.ride!==undefined&&!integer(p.ride,-1,1))return bad();
    let air=null;
    if(p.air!==undefined&&p.air!==null) {
      const a=p.air;
      if(!obj(a)||!['boot','button','bump'].includes(a.kind)||!flight(a))return bad();
      air={kind:a.kind,x0:a.x0,z0:a.z0,x1:a.x1,z1:a.z1,at:a.at,dur:a.dur,h:a.h};
    }
    let task=null;
    if(p.task!==undefined&&p.task!==null) {
      const t=p.task;
      if(!obj(t)||!['crank','hanger','iron','tear'].includes(t.kind)||!integer(t.id,0,8)||!num(t.at,0,240))return bad();
      task={kind:t.kind,id:t.id,at:t.at};
    }
    return { i: p.i, team:p.team||0, x: p.x, z: p.z, a: p.a, tool: p.tool, ink: p.ink, mess: p.mess, messBy: p.messBy, bounce: p.bounce, area: p.area, cats: p.cats,
      resting: !!p.resting, submerging: !!p.submerging, sprinting: !!p.sprinting, stampCd: p.stampCd,
      starUntil: p.starUntil || 0, shieldUntil: p.shieldUntil || 0, stunUntil: p.stunUntil || 0, buttonCd: p.buttonCd || 0, item: p.item || null, uses: p.uses || 0, ride: p.ride ?? -1, task, air };
  });
  if (new Set(players.map(p => p.i)).size !== players.length) return bad();
  if (s.grid !== null && (typeof s.grid !== 'string' || !/^[0-8]{2816}$/.test(s.grid))) return bad();
  if (['loading', 'countdown', 'play', 'over'].includes(s.phase) && (!s.round || !s.grid || players.length < 1 || !players.some(p => p.i === s.you.i))) return bad();
  // 同一快照的面积与网格必须自洽，不能让HUD与结算使用两份不同的比赛。
  let finalThumb = null;
  if (s.grid !== null) {
    const own = Uint8Array.from(s.grid, Number), counts = new Uint16Array(9);
    const indices = new Set(players.map(p => p.i));
    for (const color of own) {
      if (color && !indices.has(color)) return bad();
      counts[color]++;
    }
    if (players.some(p => p.area !== counts[p.i])) return bad();
    if (s.result !== null) finalThumb = compressThumb({ own });
  }
  if (!obj(s.effect) || (s.pattern !== null && !Object.hasOwn(PATTERNS, s.pattern))) return bad();
  const mapTheme = typeof s.effect.mapTheme === 'string' && Object.hasOwn(DYE_MAPS, s.effect.mapTheme)
    ? s.effect.mapTheme
    : (typeof s.mapTheme === 'string' && Object.hasOwn(DYE_MAPS, s.mapTheme) ? s.mapTheme : 'canyon');
  const velcroMask = s.effect.velcroMask === undefined ? 12 : s.effect.velcroMask;
  if (!integer(velcroMask, 0, 63)) return bad();
  const effect = { time: s.time, mapTheme, velcroMask };
  effect.teams=Object.fromEntries(players.map(p=>[p.i,p.team]));
  for (const key of ['wind', 'buttons', 'tailorLift', 'finale', 'flat']) effect[key] = s.effect[key] === true;
  // 拉链：每颗齿的归属（0 为张开）和两个拉链头
  if (s.effect.zip !== undefined && s.effect.zip !== null) {
    const z = s.effect.zip;
    if (!obj(z) || !Array.isArray(z.teeth) || z.teeth.length !== ZIP.teeth || z.teeth.some(t => !integer(t, 0, 8)) ||
        !Array.isArray(z.sliders) || z.sliders.length !== 2) return bad();
    const sliders = z.sliders.map(q => {
      if (!obj(q) || !num(q.x, 0, FIELD.cols) || !integer(q.by, 0, 8) || !num(q.ready, 0, 300) || !integer(q.run, 0, 1000) || ![1, -1].includes(q.dir)) return bad();
      return { x: q.x, dir: q.dir, by: q.by, ready: q.ready, run: q.run };
    });
    effect.zip = { teeth: [...z.teeth], sliders };
  }
  // 四张图的专属机关状态，按地图校验
  if (s.effect.mech !== undefined && s.effect.mech !== null) {
    const m = s.effect.mech, xz = (q) => num(q.x, 0, FIELD.cols) && num(q.z, 0, FIELD.rows), who = (i) => integer(i, 0, 8);
    if (!obj(m)) return bad();
    if (mapTheme === 'turntable') {
      if (!obj(m.crank) || !who(m.crank.by) || !num(m.crank.at, 0, 240) || !num(m.crank.ready, 0, 300)) return bad();
      effect.mech = { crank: { by: m.crank.by, at: m.crank.at, ready: m.crank.ready } };
    } else if (mapTheme === 'zipline') {
      if (!Array.isArray(m.lines) || m.lines.length !== 4 || !Array.isArray(m.towers) || m.towers.length !== 4 || !Array.isArray(m.balls) || m.balls.length > 8 || m.towers.some(t => !num(t, 0, 300))) return bad();
      effect.mech = {
        lines: m.lines.map(l => { if (!obj(l) || !who(l.by) || ![1, -1].includes(l.dir) || !num(l.k, 0, 1) || !num(l.ready, 0, 300)) return bad(); return { by: l.by, dir: l.dir, k: l.k, ready: l.ready }; }),
        towers: [...m.towers],
        balls: m.balls.map(b => { if (!obj(b) || !integer(b.id, 1, 1e6) || !who(b.by) || !num(b.x0, 0, 64) || !num(b.z0, 0, 44) || !num(b.x1, 0, 64) || !num(b.z1, 0, 44) || !num(b.at, 0, 240) || !num(b.dur, 0, 10)) return bad(); return { id: b.id, by: b.by, x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, at: b.at, dur: b.dur }; }),
      };
    } else if (mapTheme === 'ribbon') {
      if (!Array.isArray(m.irons) || m.irons.length !== 2 || !Array.isArray(m.globs) || m.globs.length > 8) return bad();
      effect.mech = {
        irons: m.irons.map(q => { if (!obj(q) || !xz(q) || !num(q.a, -8, 8) || !who(q.by) || !num(q.until, 0, 300) || !num(q.ready, 0, 300)) return bad(); return { x: q.x, z: q.z, a: q.a, by: q.by, until: q.until, ready: q.ready }; }),
        globs: m.globs.map(g => { if (!obj(g) || !integer(g.id, 1, 1e6) || !xz(g) || !who(g.by) || ![1, -1].includes(g.dir)) return bad(); return { id: g.id, x: g.x, z: g.z, by: g.by, dir: g.dir }; }),
      };
    } else if (mapTheme === 'sponge') {
      if (!Array.isArray(m.pads) || m.pads.length !== 7) return bad();
      const gateReady = m.gateReady === undefined ? DYE_MAPS.sponge.gates.map(() => 0) : m.gateReady;
      if (!Array.isArray(gateReady) || gateReady.length !== DYE_MAPS.sponge.gates.length ||
          !gateReady.every(ready => num(ready, 0, 300))) return bad();
      effect.mech = { gateReady: [...gateReady], pads: m.pads.map(q => { if (!obj(q) || !num(q.c, 0, 1) || !who(q.by) || !num(q.ready, 0, 300)) return bad(); return { c: q.c, by: q.by, ready: q.ready }; }) };
    }
  }
  if (s.flow !== undefined && (!Array.isArray(s.flow) || s.flow.length > 48)) return bad();
  const flow = (s.flow || []).map(p => {
    if (!obj(p) || !num(p.x,0,FIELD.cols) || !num(p.z,0,FIELD.rows) || !players.some(q => q.i === p.owner) || !num(p.until,0,200)) return bad();
    return { x:p.x,z:p.z,owner:p.owner,until:p.until };
  });
  const itemKinds = new Set(['bomb', 'boot', 'star', 'shield']);
  if (s.items !== undefined && (!Array.isArray(s.items) || s.items.length > 8)) return bad();
  const items = (s.items || []).map(it => {
    if (!obj(it) || typeof it.id !== 'string' || it.id.length > 24 || !itemKinds.has(it.kind) ||
        typeof it.name !== 'string' || it.name.length > 16 || !num(it.x, 0, FIELD.cols) ||
        !num(it.z, 0, FIELD.rows) || !num(it.until, 0, 220)) return bad();
    if (it.at !== undefined && !num(it.at, 0, 220)) return bad();
    return { id: it.id, kind: it.kind, name: it.name, icon: typeof it.icon === 'string' ? it.icon.slice(0, 8) : '🎁', x: it.x, z: it.z, at: it.at || 0, until: it.until };
  });
  if (s.shots !== undefined && (!Array.isArray(s.shots) || s.shots.length > 16)) return bad();
  const shots = (s.shots || []).map(q => {
    if (!obj(q) || !integer(q.id, 1, 1e6) || !players.some(p => p.i === q.by) || !flight(q)) return bad();
    return { id: q.id, by: q.by, x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1, at: q.at, dur: q.dur, h: q.h };
  });
  if (s.blasts !== undefined && (!Array.isArray(s.blasts) || s.blasts.length > 16)) return bad();
  const blasts = (s.blasts || []).map(b => {
    if (!obj(b) || !integer(b.id, 1, 1e6) || !['bomb', 'boot', 'button', 'launch', 'shield', 'zipend', 'zipfull', 'fling', 'bloom', 'hangend', 'yarn', 'steam', 'glob', 'pad', 'tear'].includes(b.kind) ||
        !players.some(p => p.i === b.by) || !num(b.x, 0, FIELD.cols) || !num(b.z, 0, FIELD.rows) || !num(b.r, 0, 20) || !num(b.at, 0, 240)) return bad();
    return { id: b.id, kind: b.kind, by: b.by, x: b.x, z: b.z, r: b.r, at: b.at };
  });
  let lastItem = null;
  if (s.lastItem !== undefined && s.lastItem !== null) {
    const li = s.lastItem;
    if (!obj(li) || typeof li.id !== 'string' || li.id.length > 24 || !itemKinds.has(li.kind) ||
        typeof li.name !== 'string' || li.name.length > 16 || !players.some(p => p.i === li.by) ||
        !num(li.x, 0, FIELD.cols) || !num(li.z, 0, FIELD.rows) || !num(li.at, 0, s.time + 0.01)) return bad();
    lastItem = { id: li.id, kind: li.kind, name: li.name, icon: typeof li.icon === 'string' ? li.icon.slice(0, 8) : '🎁', by: li.by, x: li.x, z: li.z, at: li.at };
  }
  let defense=null;
  if(s.defense!==null&&s.defense!==undefined) {
    const d=s.defense;
    if(!obj(d)||!integer(d.integrity,0,100)||!integer(d.ratio,0,100)||!integer(d.wave,0,100)||!integer(d.defeated,0,1000)||!Array.isArray(d.enemies)||d.enemies.length>18)return bad();
    const enemies=d.enemies.map(e=>{if(!obj(e)||!integer(e.id,1,1000)||!num(e.x,0,64)||!num(e.z,0,44)||!integer(e.hp,1,6)||!integer(e.target,0,2))return bad();return{id:e.id,x:e.x,z:e.z,hp:e.hp,target:e.target,...(e.boss?{boss:true}:{})};});
    if(!Array.isArray(d.zones)||d.zones.length!==3||d.zones.some(n=>!integer(n,0,100)))return bad();
    const kits=Array.isArray(d.kits)?d.kits.slice(0,4).filter(k=>obj(k)&&integer(k.id,1,10000)&&num(k.x,0,64)&&num(k.z,0,44)).map(k=>({id:k.id,x:k.x,z:k.z})):[];
    const patches=Array.isArray(d.patches)?d.patches.slice(0,4).filter(p=>obj(p)&&integer(p.id,1,10000)&&num(p.x,0,64)&&num(p.z,0,44)).map(p=>({id:p.id,x:p.x,z:p.z})):[];
    const repairs=integer(d.repairs,0,1000)?d.repairs:0;
    const kitsUsed=integer(d.kitsUsed,0,1000)?d.kitsUsed:0;
    defense={integrity:d.integrity,ratio:d.ratio,zones:[...d.zones],wave:d.wave,defeated:d.defeated,repairs,kitsUsed,kits,patches,enemies};
  }
  const event = e => {
    if (!obj(e) || !Object.hasOwn(EVENTS, e.id) || !num(e.at, 0, 180) || !integer(e.seed, 0, 0xffffffff)) return bad();
    return { id: e.id, at: e.at, seed: e.seed };
  };
  if (!Array.isArray(s.events) || s.events.length > 8) return bad();
  const events = s.events.map(event), nextEvent = s.nextEvent === null ? null : event(s.nextEvent);
  const chat = Array.isArray(s.chat) ? s.chat.slice(-20).filter(c => obj(c) && integer(c.seq, 1, 1e9) && integer(c.i, 1, 8) && name(c.name) && typeof c.text === 'string' && c.text.length > 0 && c.text.length <= 120).map(c => ({ seq: c.seq, i: c.i, name: c.name, text: c.text, at: Number.isFinite(c.at) ? Math.trunc(c.at) : 0 })) : [];
  let result = null;
  if (s.result !== null) {
    const r = s.result;
    if (!obj(r) || r.round !== s.round || r.mode !== s.mode || typeof r.complete !== 'boolean' ||
        typeof r.reason !== 'string' || r.reason.length > 32 || !num(r.time, 0, s.duration) ||
        (r.complete && (r.reason !== 'complete' || r.time !== s.duration)) || !/^[0-8]{192}$/.test(r.thumb) ||
        !Array.isArray(r.players) || r.players.length !== players.length) return bad();
    const standings = r.players.map(p => {
      if (!obj(p) || !players.some(q => q.i === p.i) || !name(p.name) || !integer(p.area, 0, 2816) ||
          !integer(p.coins, 0, 1000) || typeof p.win !== 'boolean' || typeof p.tied !== 'boolean' ||
          !integer(p.painted, 0, 1000000) || !integer(p.messes, 0, 1000000) || !integer(p.stamps, 0, 1000000) ||
          !integer(p.cats, 0, 1000) || typeof p.rainbow !== 'boolean' ||
          (!r.complete && (p.coins || p.win))) return bad();
      if(p.team!==undefined&&!integer(p.team,0,2))return bad();
      if(p.guards!==undefined&&!integer(p.guards,0,1000))return bad();
      if(p.comeback!==undefined&&typeof p.comeback!=='boolean')return bad();
      if(p.clean!==undefined&&typeof p.clean!=='boolean')return bad();
      if(!r.complete && (p.comeback || p.clean)) return bad();
      return { i: p.i,team:p.team||0, name: p.name, area: p.area, coins: p.coins, win: p.win, tied: p.tied,
        painted: p.painted, guards:p.guards||0, messes: p.messes, stamps: p.stamps, cats: p.cats, rainbow: p.rainbow,
        comeback: p.comeback === true, clean: p.clean === true };
    });
    if (new Set(standings.map(p => p.i)).size !== standings.length || standings.reduce((n, p) => n + p.area, 0) > 2816) return bad();
    if (r.time !== s.time || r.thumb !== finalThumb ||
        standings.some(p => p.area !== players.find(q => q.i === p.i)?.area)) return bad();
    let pattern = null;
    if (s.mode === 'pattern') {
      if (!obj(r.pattern) || !integer(r.pattern.ratio, 0, 100)) return bad();
      if (!s.pattern || r.pattern.ratio !== patternScore(r.thumb, PATTERNS[s.pattern]).ratio) return bad();
      pattern = { ratio: r.pattern.ratio };
    }
    let defenseResult=null;
    if(s.mode==='defense') {
      const d=r.defense;
      const grid={own:Uint8Array.from(s.grid,Number)},zones=defenseZoneCoverage(grid);
      if(!obj(d)||!integer(d.integrity,0,100)||!integer(d.ratio,0,100)||!integer(d.defeated,0,1000)||typeof d.cleared!=='boolean'||d.ratio!==defenseCoverage(grid)||!Array.isArray(d.zones)||d.zones.length!==3||d.zones.some((n,i)=>n!==zones[i])||d.cleared!==(d.integrity>=30&&zones.every(n=>n>=60)))return bad();
      defenseResult={integrity:d.integrity,ratio:d.ratio,zones,defeated:d.defeated,cleared:d.cleared};
    }
    result = { round: r.round, mode: r.mode, reason: r.reason, complete: r.complete, time: r.time,
      thumb: r.thumb, players: standings, pattern, defense:defenseResult };
  }
  if (s.phase === 'over' && !result) return bad();
  return { protocol: 1, id: s.id, code: s.code, revision: s.revision, capacity: s.capacity,
    phase: s.phase, mode: s.mode, mapTheme, seed: s.seed, pattern: s.pattern, day: typeof s.day === 'string' ? s.day.slice(0, 10) : '',
    round: s.round, time: s.time, duration: s.duration, countdown: s.countdown, paused: s.paused,
    you: { i: s.you.i, role: s.you.role }, members, players, effect, flow, items, shots, blasts, lastItem, defense, events, nextEvent, chat, grid: s.grid, result };
}
