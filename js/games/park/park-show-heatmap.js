// 游乐园 3D 实景数据热力图、海湾天象奇观与 20:00 夜间大秀编排引擎：从 ParkLife 拆出的独立视觉演艺子模块。
import { THREE, sph, torus, glow, textPlane, disposeSceneResources } from '../../core/kit.js';
import { scratch } from '../../core/kernel.js';
import { audio } from '../../core/audio.js';
import { S, save } from '../../core/state.js';
import { ui } from '../../ui/ui.js';
import { rideLayout, sceneryOf } from '../../shared/park-scenery.js';
import {
  evalRideQueue, bestStaffroomAddonMults, sceneryUid, showCost, recordParkLedger,
} from '../../shared/seaside-park.js';
import { SHOW_MUSIC, SHOW_SECTIONS, SECTION_SECS, SHOW_DURATION, SHOW_END, claimShow, showRockets } from '../../shared/park-crowd.js';

const NEON = {
  pink: ['#ff8fd0', '#b48ae0'],
  gold: ['#ffd46a', '#7cc8ff'],
  rainbow: ['#ff8fa3', '#ffe07a', '#8fe3a8', '#7cc8ff', '#b9a2ff'],
};

const HEATMAP_MODES = ['off', 'scenery', 'mood', 'maint', 'revenue', 'crowd', 'hygiene'];
const _cellMat = new THREE.Matrix4();
const _cellCol = new THREE.Color();

const HEATMAP_STYLES = {
  scenery: (id, r) => ({
    col: r.queueScenery >= 80 ? '#3fd87f' : r.queueScenery >= 40 ? '#ffd46a' : '#ff6b7a',
    txt: `✨美化 ${r.queueScenery}% · 声望 ${r.prestigePoints}`,
  }),
  mood: (id, r) => ({
    col: r.efn.nausea >= 5 ? '#c77dff' : r.efn.excitement >= 6 ? '#3fd87f' : '#7cc8ff',
    txt: `⚡E${r.efn.excitement} 😱F${r.efn.fear} 🤢N${r.efn.nausea}`,
  }),
  maint: (id, r) => ({
    col: r.reliability >= 80 ? '#3fd87f' : r.reliability >= 50 ? '#ffd46a' : '#ff5a5a',
    txt: `🔧可靠度 ${r.reliability}% · ${r.ageName}`,
  }),
  revenue: (id, r) => {
    const ratio = r.ticketPrice / Math.max(1, r.goldenPrice);
    return {
      col: ratio <= 1.05 ? '#3fd87f' : ratio <= 1.25 ? '#ffd46a' : '#ff6b7a',
      txt: `💰票价 ${r.ticketPrice}/${r.goldenPrice} · 游玩 ${S.park.plays?.[id] || 0}次`,
    };
  },
  crowd: (id, _r, life, grid) => {
    const q = evalRideQueue(S.park, id, grid);
    const waiting = (life.crowd?.visitors || []).filter((v) => v.state === 'queue' && v.target === id).length;
    const load = waiting / Math.max(1, q.capacity);
    return {
      col: load >= 0.85 ? '#ff5a36' : load >= 0.45 ? '#ffd46a' : '#3fd87f',
      txt: `👥排队 ${waiting}/${q.capacity}${q.hasFastpass ? ' · ⚡优速通' : ''}`,
    };
  },
};

function addHeatCells(root, cells, colorOf, y = 0.26) {
  if (!cells?.length) return;
  const geo = new THREE.PlaneGeometry(3.6, 3.6);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide,
  });
  const im = new THREE.InstancedMesh(geo, mat, cells.length);
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    _cellMat.makeTranslation(c.wx, y, c.wz);
    im.setMatrixAt(i, _cellMat);
    im.setColorAt(i, _cellCol.set(colorOf(c)));
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.renderOrder = 2;
  im.userData.heatCells = cells.length;
  root.add(im);
}

function addHeatBillboard(root, text, x, y, z, col) {
  const label = textPlane(text, { size: 38, height: 0.82, bg: 'rgba(22,28,58,0.92)', color: col });
  label.position.set(x, y, z);
  label.material.depthTest = false;
  label.renderOrder = 8;
  label.userData.billboard = true;
  root.add(label);
  return label;
}

function addSecurityMaintOverlays(life) {
  const root = life.heatmapRoot;
  const sc = S.park.scenery || [];
  const dmgMap = S.park.ops?.damagedScenery || null;
  for (let i = 0; i < sc.length; i++) {
    const e = sc[i], [id, x, z] = e;
    if (id === 'sv_cctv' || sceneryOf(id)?.security) {
      const r = 18 * (bestStaffroomAddonMults(S.park, x, z).cctvMult || 1);
      root.add(torus(r, 0.16, glow('#4cc9f0', '#2cd4ff', 0.85, 2.0), x, 0.36, z, { rx: Math.PI / 2, cast: false }));
      addHeatBillboard(root, `📹 CCTV 覆盖 ${Math.round(r)}m`, x, 3.3, z, '#4cc9f0');
    }
    if (dmgMap && dmgMap[sceneryUid(e)]) {
      root.add(torus(2.2, 0.16, glow('#ff5a5a', '#ff2a1f', 0.9, 2.4), x, 0.38, z, { rx: Math.PI / 2, cast: false }));
      addHeatBillboard(root, '🔧 待机械师维修', x, 3.8, z, '#ff5a5a');
    }
  }
}

function addHygieneOverlays(life, grid) {
  const root = life.heatmapRoot;
  const negCells = grid?.listActive('negative') || [];
  addHeatCells(life.heatGridRoot || root, negCells, (c) => (c.neg <= -12 ? '#b84dff' : '#ff5a9d'), 0.28);
  const sc = S.park.scenery || [];
  for (let i = 0; i < sc.length; i++) {
    const e = sc[i];
    const [id, x, z, , cfg] = e;
    if (id === 'fc_hedge' || cfg?.sh) {
      root.add(torus(id === 'fc_hedge' ? 2.6 : 3.4, 0.14, glow('#5de69c', '#5de69c', 0.72, 1.8), x, 0.34, z, { rx: Math.PI / 2, cast: false }));
    }
    if (id !== 'sv_staffroom' && id !== 'sv_toilet') continue;
    const isDirtyToilet = id === 'sv_toilet' && ((life.crowd?.shopStats?.[i]?.dirt || 0) >= 50 || Boolean(S.park.ops?.restroomDirty?.[i]));
    if (id === 'sv_toilet' && !isDirtyToilet) continue;
    const col = '#d96bff';
    root.add(torus(3.8, 0.16, glow(col, col, 0.85, 2.0), x, 0.36, z, { rx: Math.PI / 2, cast: false }));
    addHeatBillboard(root, id === 'sv_staffroom' ? '🌫️ 后勤辐射 · 宜绿篱遮挡' : '🚻 洗手间待保洁', x, 4.2, z, col);
  }
  for (const lit of life.litter || []) {
    const lx = lit?.x ?? lit?.[0], lz = lit?.z ?? lit?.[1];
    if (Number.isFinite(lx) && Number.isFinite(lz)) {
      root.add(torus(1.4, 0.12, glow('#ff5a9d', '#ff5a9d', 0.85, 2.0), lx, 0.35, lz, { rx: Math.PI / 2, cast: false }));
    }
  }
  addSecurityMaintOverlays(life);
}

function buildWeatherProps(root, wid) {
  if (wid === 'rainbow') {
    const colors = ['#ff6b8b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#b197fc'];
    colors.forEach((col, i) => {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(46 - i * 1.05, 0.45, 10, 48, Math.PI), glow(col, col, 0.85, 2.2));
      arc.position.set(0, 1.5, -34);
      root.add(arc);
    });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, r = 6 + (i % 7) * 3.8;
      const drop = sph(0.14, glow('#b5f2ff', '#ffffff', 0.8, 2.0), Math.cos(a) * r, 3 + (i % 6) * 2.2, -2 + Math.sin(a) * r, { sy: 1.8, cast: false });
      drop.userData = { bx: drop.position.x, by: drop.position.y, bz: drop.position.z, phase: i * 0.45 };
      root.add(drop); root.userData.floaters.push(drop);
    }
    return;
  }
  if (wid === 'aurora') {
    const cols = ['#48f5c8', '#7cc8ff', '#d08bff', '#69f0ae'];
    cols.forEach((col, i) => {
      const rib = torus(36 + i * 4.5, 0.65, glow(col, col, 0.95, 2.8), 0, 26 + i * 2.4, -22 - i * 3, { rx: Math.PI * 0.42, rz: (i - 1.5) * 0.14, cast: false });
      root.add(rib); root.userData.ribbons.push(rib);
    });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, r = 8 + (i % 6) * 4.5;
      const star = sph(0.18, glow('#fff6b8', '#48f5c8', 0.95, 2.8), Math.cos(a) * r, 5 + (i % 5) * 2.8, -2 + Math.sin(a) * r, { cast: false });
      star.userData = { bx: star.position.x, by: star.position.y, bz: star.position.z, phase: i * 0.6 };
      root.add(star); root.userData.floaters.push(star);
    }
    return;
  }
  if (wid === 'sakura') {
    const cols = ['#ff9ebb', '#ffd6e7', '#ffe58a', '#ffb8d1'];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2, r = 4 + (i % 8) * 3.4, c = cols[i % cols.length];
      const petal = sph(0.16, glow(c, c, 0.75, 1.9), Math.cos(a) * r, 2.5 + (i % 7) * 1.9, -2 + Math.sin(a) * r, { sx: 1.4, sy: 0.45, sz: 1.1, cast: false });
      petal.userData = { a, r, by: petal.position.y, phase: i * 0.35 };
      root.add(petal); root.userData.floaters.push(petal);
    }
    return;
  }
  if (wid === 'heatwave') {
    const sunOrb = sph(4.2, glow('#ffe066', '#ff9f43', 0.95, 2.8), -18, 34, -28, { cast: false });
    const halo1 = torus(6.2, 0.28, glow('#ffd46a', '#ff9f43', 0.85, 2.4), -18, 34, -28, { cast: false });
    const halo2 = torus(8.4, 0.18, glow('#fff3b0', '#ffd46a', 0.8, 2.0), -18, 34, -28, { ry: Math.PI / 4, cast: false });
    root.add(sunOrb, halo1, halo2);
    root.userData.ribbons.push(halo1, halo2);
  }
}

export function setHeatmapMode(life, mode = 'off') {
  life.heatmapMode = HEATMAP_MODES.includes(mode) ? mode : 'off';
  rebuildHeatmapLayer(life);
}

export function rebuildHeatmapLayer(life) {
  disposeSceneResources(life.heatmapRoot);
  life.heatmapRoot.clear();
  if (life.heatGridRoot) {
    disposeSceneResources(life.heatGridRoot);
    life.heatGridRoot.clear();
  }
  const mode = life.heatmapMode;
  if (!mode || mode === 'off') return;
  const grid = life.heatGrid?.sync?.(S.park, life.heatRuntime?.() || {}) || null;
  if (mode === 'scenery' && grid) {
    addHeatCells(life.heatGridRoot || life.heatmapRoot, grid.listActive('scenery'), (c) => (c.net >= 0 ? '#3fd87f' : '#ff5a6e'), 0.26);
  } else if (mode === 'crowd' && grid) {
    addHeatCells(life.heatGridRoot || life.heatmapRoot, grid.listActive('crowd'), (c) => {
      const load = c.crowd + c.queueLoad;
      return load >= 6 ? '#ff5a36' : load >= 3 ? '#ffd46a' : '#3fd87f';
    }, 0.28);
  } else if (mode === 'hygiene') {
    addHygieneOverlays(life, grid);
    return;
  }
  if (mode === 'maint') addSecurityMaintOverlays(life);
  const resolveStyle = HEATMAP_STYLES[mode];
  for (const [id, spot] of Object.entries(rideLayout(S.park))) {
    const { col, txt } = resolveStyle ? resolveStyle(id, life.view.rating(id), life, grid) : { col: '#4cd97b', txt: '' };
    const ring = torus(spot.r + 1.1, 0.18, glow(col, col, 0.85, 2.2), spot.at[0], 0.36, spot.at[2], { rx: Math.PI / 2, cast: false });
    const label = textPlane(txt, { size: 42, height: 0.95, bg: 'rgba(22,28,58,0.92)', color: col });
    const ly = id === 'ferris' ? 13.5 : id === 'swing' || id === 'pirate' ? 8.6 : 5.4;
    label.position.set(spot.at[0], ly, spot.at[2]);
    label.material.depthTest = false;
    label.renderOrder = 8;
    label.userData.billboard = true;
    life.heatmapRoot.add(ring, label);
  }
}

// —— 动态海湾天象与气象奇观引擎（彩虹糖霜微雨、盛夏热带骄阳、极光流星幻夜、星梦花吹雪） ——
export function syncWeatherEffect(life, _dt = 0) {
  const wid = S.park.ops?.weather || 'sunny';
  if (life.weatherId !== wid) {
    life.weatherId = wid;
    disposeSceneResources(life.weatherRoot);
    life.weatherRoot.clear();
    life.weatherRoot.userData = { floaters: [], ribbons: [] };
    buildWeatherProps(life.weatherRoot, wid);
  }
  const t = life.view.time;
  const { floaters = [], ribbons = [] } = life.weatherRoot.userData || {};
  for (let i = 0; i < ribbons.length; i++) ribbons[i].rotation.z = Math.sin(t * 0.6 + i) * 0.18;
  for (let i = 0; i < floaters.length; i++) {
    const f = floaters[i], u = f.userData;
    if (life.weatherId === 'sakura') {
      const ang = u.a + t * 0.28;
      f.position.x = Math.cos(ang) * u.r;
      f.position.z = -2 + Math.sin(ang) * u.r;
      f.position.y = 1.6 + ((u.by + 14 - ((t * 1.4 + u.phase) % 12)) % 12);
      f.rotation.y = t * 1.8 + u.phase;
    } else {
      f.position.y = u.by + Math.sin(t * 1.6 + u.phase) * 0.85;
    }
  }
}

export function setNeonLights(life, colors) {
  const bulbs = life.view.models.ferris.userData.bulbs;
  if (!colors) {
    if (life.neonSaved) bulbs.forEach((b, i) => { b.material = life.neonSaved[i]; });
    life.neon = null; life.neonSaved = null;
    return;
  }
  life.neonMat ||= glow(colors[0], colors[0], 1, 2.6);
  life.neonSaved ||= bulbs.map((b) => b.material);
  bulbs.forEach((b) => { b.material = life.neonMat; });
  life.neon = colors;
}

export function startShowDirector(life, preview = false) {
  if (life.show) return;
  const park = S.park, music = SHOW_MUSIC.find((m) => m.id === park.show.music) || SHOW_MUSIC[0];
  life.view.stopFollowVisitor();
  life.show = { preview, day: S.gday || 0, t: 0, sec: -1, audience: life.crowd.visitors.length };
  if (life.calmShow) clearShowEffects(life);
  audio.startMusic(music.mode);
  life.view.showBanner(preview ? '免费预演' : '海湾夜秀', sectionTitle(0));
}

function sectionTitle(sec) {
  return `${sec + 1}/${SHOW_SECTIONS.length} ${SHOW_SECTIONS[sec]}`;
}

function clearShowEffects(life) {
  // 清掉尚未升空的烟花，保留同帧排队的轨道机关。
  life.pending = life.pending.filter(item => !item.rocket);
  setNeonLights(life, null);
  life.fx.clear();
}

export function setShowCalm(life, enabled) {
  life.calmShow = Boolean(enabled);
  if (!life.show) return;
  if (life.calmShow) clearShowEffects(life);
  life.view.showBanner(null, sectionTitle(Math.max(0, life.show.sec)));
}

function playSection(life, b) {
  for (const r of showRockets(b.fw, life.show.preview)) life.pending.push({ at: life.view.time + r.delay, rocket: [r.x, r.kind] });
  setNeonLights(life, NEON[b.light] || null);
  if (b.light === 'water' || b.fx === 'fountain') life.fx.waterShow(scratch.v3(0, 1, -1, -30), SECTION_SECS);
  if (b.light === 'stars' || b.fx === 'stars') life.fx.seaStars(scratch.v3(0, 0, 0, -2), SECTION_SECS);
  if (b.fx === 'drone') life.fx.droneFormation(scratch.v3(0, 0, 0, -2), SECTION_SECS);
}

export function stepShowDirector(life, dt) {
  const sh = life.show;
  if (!sh) return;
  sh.t += dt;
  const sec = Math.floor(sh.t / SECTION_SECS), beats = S.park.show.beats;
  if (sec !== sh.sec && sec < beats.length) {
    sh.sec = sec;
    life.view.showBanner(null, sectionTitle(sec));
    if (!life.calmShow) playSection(life, beats[sec]);
  }
  if (life.neon) {
    const c = life.neon, k = Math.floor(sh.t * 3);
    life.neonMat.emissive.set(c[k % c.length]);
    life.neonMat.color.set(c[k % c.length]);
  }
  if (sh.t < SHOW_DURATION) return;
  setNeonLights(life, null);
  life.show = null;
  audio.startMusic('park');
  life.view.showBanner('', '');
  if (sh.preview) {
    ui.toast('预演完毕 · 免费，不发奖券。', { dedupeKey: 'park-preview' });
    return;
  }
  const res = claimShow(S.park, sh.day, sh.audience);
  if (res.ok) {
    const cost = showCost(S.park.show);
    if (cost > 0) {
      S.coins = Math.max(0, Math.round((S.coins || 0) - cost));
      recordParkLedger(S.park, 'marketingCost', cost);
    }
    if (life.crowd) {
      life.crowd.postShowBoostUntil = (life.crowd.t || 0) + 120;
      for (const v of life.crowd.visitors || []) {
        if (!v.gone) v.mood = Math.min(100, (v.mood ?? 65) + 6);
      }
    }
    save(); audio.sfx('fanfare');
    const costTxt = cost > 0 ? `，耗材 -${cost} 噗灵` : '';
    ui.toast(`今晚的大秀落幕了：${sh.audience} 位游客看完，+${res.tickets} 张欢庆奖券${costTxt}（散场 120s 消费热潮已开启）`, { kind: 'live-reward', life: 4500 });
    life.view.refreshHub();
    ui.refreshAll?.();
  }
}

export function stopShowDirector(life) {
  if (!life.show) return;
  const { preview, day } = life.show;
  clearShowEffects(life);
  life.show = null;
  audio.startMusic('park');
  life.view.showBanner('', '');
  if (preview) return;
  // 只暂停本次入园的自动开演，不能把中途离场记成已领过奖励。
  life.postponedDay = day;
  const canResume = (S.gday || 0) === day && S.clock < SHOW_END;
  ui.toast('演出已停，未扣耗材也未发奖。' + (canResume ? '23:00 前可在总控台重新开演。' : ''), { life: 4000 });
}
