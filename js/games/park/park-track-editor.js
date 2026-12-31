// 游乐园 3D 样条造轨编辑器与通用建造相机控制器（TrackEditor、overheadCam、TRACK_PRESETS、ratingBars）。
import { THREE, sph, cyl, torus, glow, mat, textPlane, disposeSceneResources } from '../../core/kit.js';
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { S, save } from '../../core/state.js';
import { h } from '../../core/util.js';
import { parkToolLabel } from './park-tool-label.js';
import { ui } from '../../ui/ui.js';
import {
  TRACK_RULES, SEGMENTS, segmentOf, sampleTrack, checkTrack, simulate,
  trackStats, moveNode, setHeight, setSegment, nodeBank, setBank, autoBankTrack,
  insertNode, removeNode, defaultTrack,
} from '../../shared/park-tracks.js';
import { parkStar, parkZone, saveTrack } from '../../shared/seaside-park.js';
import { sandbagCar } from '../../models/park-builds.js';
import { createTrackControls } from './park-track-controls.js';

const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();

export function groundAt(x, y) {
  return app.ray(x, y).ray.intersectPlane(plane, hit) ? hit.clone() : null;
}

// 大师预设蓝图：双峰冲浪线 / 贴海音律环线（站台对齐 TRACK_RULES，均通过海湾边界与试车物理检定）。
export const TRACK_PRESETS = {
  coaster: {
    twin: [[34, -2, 3, 'chain'], [42, -16, 16, 'chain'], [54, -30, 24, 'normal'], [70, -24, 3, 'splash'], [78, -6, 3, 'chain'], [76, 14, 18, 'normal'], [62, 26, 3, 'rainbow'], [48, 26, 7, 'jelly'], [38, 12, 4, 'shutter']],
    surf: [[34, -2, 3, 'chain'], [42, -16, 11, 'launch'], [58, -32, 21, 'normal'], [76, -20, 3, 'splash'], [80, 2, 3, 'rainbow'], [72, 22, 12, 'jelly'], [52, 28, 6, 'shutter'], [38, 14, 4, 'normal']],
  },
  flume: {
    twin: [[-34, -2, 2, 'chain'], [-44, -18, 9, 'chain'], [-60, -28, 11.5, 'normal'], [-74, -16, 2.5, 'splash'], [-76, 4, 2.5, 'chain'], [-64, 22, 8.5, 'jelly'], [-48, 26, 3, 'shutter'], [-38, 12, 2, 'normal']],
    surf: [[-34, -2, 2, 'chain'], [-44, -16, 8.5, 'chain'], [-62, -26, 10.5, 'normal'], [-76, -10, 2.5, 'splash'], [-72, 10, 2.5, 'rainbow'], [-58, 24, 3, 'jelly'], [-44, 24, 2.5, 'shutter'], [-36, 10, 2, 'normal']],
  },
};

export function overheadCam(view, cx, cz, dist) {
  const cam = { x: cx, y: 0, z: cz, dist, yaw: 0.35, pitch: 0.95, goal: null, saved: null };
  cam.apply = (dt = 0) => {
    if (cam.goal) {
      const g = cam.goal, k = dt > 0 ? Math.min(1, 1 - Math.exp(-dt * 11)) : 1;
      const dyaw = Math.atan2(Math.sin(g.yaw - cam.yaw), Math.cos(g.yaw - cam.yaw));
      cam.x += (g.x - cam.x) * k; cam.y += (g.y - cam.y) * k; cam.z += (g.z - cam.z) * k;
      cam.dist += (g.dist - cam.dist) * k; cam.pitch += (g.pitch - cam.pitch) * k; cam.yaw += dyaw * k;
      if (Math.hypot(g.x - cam.x, g.z - cam.z, g.dist - cam.dist) < 0.03 && Math.abs(g.pitch - cam.pitch) < 0.005 && Math.abs(dyaw) < 0.005) { Object.assign(cam, g); cam.goal = null; }
    }
    const c = Math.cos(cam.pitch) * cam.dist;
    view.camera.position.set(cam.x + Math.sin(cam.yaw) * c, cam.y + Math.sin(cam.pitch) * cam.dist, cam.z + Math.cos(cam.yaw) * c);
    view.camera.lookAt(cam.x, cam.y, cam.z); view.camera.updateMatrixWorld();
  };
  cam.pan = (dx, dy) => { cam.goal = null; const k = cam.dist * 0.0018, cs = Math.cos(cam.yaw), sn = Math.sin(cam.yaw); cam.x -= (dx * cs + dy * sn) * k; cam.z -= (-dx * sn + dy * cs) * k; };
  cam.zoom = (d) => { cam.goal = null; cam.dist = Math.max(12, Math.min(140, cam.dist * (d > 0 ? 1.1 : 0.9))); };
  cam.rotate = (dyaw) => { cam.goal = null; cam.yaw += dyaw; };
  cam.togglePitch = () => { cam.goal = null; cam.pitch = cam.pitch > 1.15 ? 0.92 : 1.38; };
  cam.reset = (nx = cx, nz = cz, nd = dist) => { cam.goal = null; cam.saved = null; cam.x = nx; cam.y = 0; cam.z = nz; cam.dist = nd; cam.yaw = 0.35; cam.pitch = 0.95; };
  cam.focusLeftThird = (fx, fy, fz, radius = 2.4, ry = 0) => {
    if (!cam.saved) cam.saved = { x: cam.x, y: cam.y, z: cam.z, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch };
    const yaw = 0.32 + Math.sin(ry || 0) * 0.2, pitch = 0.58, d = Math.max(13.5, Math.min(28, radius * 2.55 + 10.5));
    const aspect = (app.width || innerWidth || 866) / Math.max(1, app.height || innerHeight || 412);
    const shiftRight = d * Math.tan(((view.camera.fov || 42) * Math.PI) / 360) * aspect * 0.44;
    cam.goal = { x: fx + Math.cos(yaw) * shiftRight, y: fy + Math.min(2.0, Math.max(0.5, radius * 0.28)), z: fz - Math.sin(yaw) * shiftRight, dist: d, yaw, pitch };
  };
  cam.restoreSaved = (instant = false) => {
    if (!cam.saved) { cam.goal = null; return; }
    if (instant) { Object.assign(cam, cam.saved); cam.goal = null; cam.saved = null; cam.apply(0); } else { cam.goal = { ...cam.saved }; cam.saved = null; }
  };
  cam.apply(0);
  return cam;
}

export function switchBuildEditor(view, currentEditor, targetId) {
  const star = parkStar(S.park), zLv = parkZone(S.park);
  if (targetId === 'flume' && star < 3 && zLv < 3) { ui.toast('乐园到 ★3 或扩建对应岛域才能建造漂流水道', { dedupeKey: 'park-lock' }); audio.sfx('error'); return; }
  if (targetId === 'coaster' && star < 4 && zLv < 4) { ui.toast('乐园到 ★4 或扩建对应岛域才能建造海豚过山车', { dedupeKey: 'park-lock' }); audio.sfx('error'); return; }
  if (currentEditor.close(true) !== false) view.openEditor(targetId);
}

export function ratingBars(r) {
  const bar = (name, v) => h('div', { class: 'park-bar' }, h('span', {}, name), h('i', {}, h('b', { style: { width: v + '%' } })), h('em', {}, String(v)));
  const efnTxt = r.efn ? ` · E${r.efn.excitement}/F${r.efn.fear}/N${r.efn.nausea}` : '';
  return h('div', { class: 'park-rating' }, bar('奇想', r.wonder), bar('欢笑', r.joy), bar('治愈', r.cozy),
    h('p', { class: 'park-rating-star' }, '★'.repeat(r.star) + '☆'.repeat(5 - r.star) + `  奖券 ×${r.mult}` + efnTxt));
}

// —— 造轨（保留连续样条桩点与沙袋试车物理检定，外壳对齐家园装修风格） ——
export class TrackEditor {
  constructor(view, kind) {
    this.view = view; this.kind = kind; this.rule = TRACK_RULES[kind];
    this.nodes = view.tracks[kind].nodes.map((n) => [...n]);
    this.tested = view.tracks[kind].ok; this.sel = 1; this.drag = null; this.test = null;
    const a = this.rule.area;
    this.cam = overheadCam(view, (a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2, 95);
    this.handles = new THREE.Group(); view.scene.add(this.handles);
    this.controls = createTrackControls(this);
    this.mountPanel();
    this.rebuild();
  }
  mountPanel() {
    const segOptions = SEGMENTS.filter((s) => s.kinds.includes(this.kind)).map((s) => h('option', { value: s.id }, s.name));
    const isCoaster = this.kind === 'coaster';
    this.titleEl = h('b');
    this.heightEl = h('input', { type: 'range', min: this.rule.y[0], max: this.rule.y[1], step: 0.5, 'aria-label': '离海高度' });
    this.heightOut = h('output');
    this.bankEl = isCoaster ? h('input', { type: 'range', min: -65, max: 65, step: 5, 'data-build': 'bank', 'aria-label': '弯道侧倾角' }) : null;
    this.bankOut = isCoaster ? h('output') : null;
    this.segEl = h('select', { 'aria-label': '这一段的轨段' }, segOptions);
    this.statsEl = h('dl', { class: 'park-stats' });
    this.ratingEl = h('div');
    this.chart = h('canvas', { class: 'park-chart', width: 240, height: 60 });
    this.tipEl = h('p', { class: 'park-tip', 'aria-live': 'polite' });
    this.insertBtn = h('button', { class: 'btn alt sm bento-tile', 'data-build': 'insert', onclick: () => this.edit(insertNode(this.kind, this.nodes, this.sel), this.sel + 1) }, '插一根桩');
    this.removeBtn = h('button', { class: 'btn alt sm bento-tile', 'data-build': 'remove', onclick: () => this.edit(removeNode(this.kind, this.nodes, this.sel), Math.max(1, this.sel - 1)) }, '拔掉这根');
    this.autoBankBtn = isCoaster ? h('button', {
      type: 'button',
      class: 'btn alt sm bento-tile',
      'data-build': 'auto-bank',
      onclick: () => {
        this.edit(autoBankTrack(this.kind, this.nodes), this.sel);
        audio.sfx('tap');
        ui.toast('✨ 已按弯道曲率自动校准全线侧倾角！', { dedupeKey: 'park-autobank' });
      },
    }, '智能侧倾') : null;
    this.moreEl = h('select', { class: 'park-more', 'aria-label': '更多', onchange: (e) => {
      const v = e.target.value; e.target.value = '';
      if (v === 'reset') this.edit(defaultTrack(this.kind).nodes.map((n) => [...n]), 1);
      else if (v === 'twin' || v === 'surf') this.edit(TRACK_PRESETS[this.kind][v].map((n) => [...n]), 1);
      else if (v === 'scenery') switchBuildEditor(this.view, this, 'scenery');
      else if (v === 'other-track') switchBuildEditor(this.view, this, this.kind === 'coaster' ? 'flume' : 'coaster');
      else if (v === 'discard') this.requestDiscard();
    } },
      h('option', { value: '' }, '更多 / 蓝图…'),
      h('option', { value: 'twin' }, '蓝图：双峰冲浪线'),
      h('option', { value: 'surf' }, '蓝图：贴海音律线'),
      h('option', { value: 'reset' }, '恢复默认线路'),
      h('option', { value: 'scenery' }, '🏡 切到家园式造景'),
      h('option', { value: 'other-track' }, this.kind === 'coaster' ? '🌊 切到漂流水道' : '🎢 切到海豚过山车'),
      h('option', { value: 'discard' }, '放弃修改退出'));
    this.heightEl.addEventListener('input', () => this.edit(setHeight(this.kind, this.nodes, this.sel, +this.heightEl.value), this.sel, true, this.heightEl));
    if (this.bankEl) this.bankEl.addEventListener('input', () => this.edit(setBank(this.kind, this.nodes, this.sel, +this.bankEl.value), this.sel, true, this.bankEl));
    this.heightEl.addEventListener('change', this.controls.end);
    this.bankEl?.addEventListener('change', this.controls.end);
    this.segEl.addEventListener('change', () => this.edit(setSegment(this.kind, this.nodes, this.sel, this.segEl.value), this.sel));
    this.collapseTrackBtn = h('button', {
      type: 'button', class: 'park-insp-close bento-tile', title: '收起或展开参数面板', 'aria-expanded': 'true',
      onclick: () => {
        const min = this.el.classList.toggle('is-collapsed');
        this.collapseTrackBtn.setAttribute('aria-expanded', String(!min));
        this.collapseTrackBtn.replaceChildren(min ? parkToolLabel('▴', '展开') : parkToolLabel('▾', '收起'));
        audio.sfx('tab');
      },
    }, parkToolLabel('▾', '收起'));
    this.el = h('div', { class: 'park-build bento-row-card', 'data-editor': this.kind },
      h('header', { class: 'park-track-head bento-stat-bar' },
        h('div', {}, h('h3', {}, this.rule.name), h('small', {}, '拖桩子挪位置 · 拖空白处移动视角 · 滚轮缩放')),
        this.collapseTrackBtn),
      h('div', { class: 'park-track-body' },
        h('section', { class: 'park-node bento-row-card' }, this.titleEl,
          h('label', {}, '离海高度', this.heightEl, this.heightOut),
          this.bankEl && h('label', {}, '弯道侧倾', this.bankEl, this.bankOut),
          h('label', {}, '这一段', this.segEl),
          h('div', { class: 'park-row' }, this.insertBtn, this.removeBtn, this.autoBankBtn)),
        this.controls.panel, this.tipEl, this.statsEl, this.ratingEl, this.chart),
      h('div', { class: 'park-row' }, this.moreEl,
        h('button', { class: 'btn alt sm bento-tile', 'data-build': 'done', onclick: () => this.close(true) }, '完成'),
        h('button', { class: 'btn sm bento-tile', 'data-build': 'test', onclick: () => this.runTest() }, '试车检定')));
    this.view.hudEl.append(this.el);
  }
  edit(nodes, sel, quiet = false, group = null) {
    if (this.test || !this.el.isConnected) return;
    const changed = this.controls.record(nodes, group);
    if (changed) {
      this.nodes = nodes;
      this.tested = false;
    }
    this.sel = Math.max(0, Math.min(this.nodes.length - 1, sel));
    this.rebuild(quiet && !changed);
  }
  rebuild(quiet = false) {
    this.controls.sync();
    this.samples = sampleTrack(this.nodes);
    this.view.previewTrack(this.kind, this.nodes, this.samples);
    this.syncHandles();
    const n = this.nodes[this.sel], seg = segmentOf(n[3]);
    this.titleEl.textContent = this.sel === 0 ? '0 号桩 · 站台（不能移动）' : `第 ${this.sel} 号桩`;
    this.heightEl.value = n[2]; this.heightEl.disabled = this.sel === 0; this.heightOut.textContent = n[2].toFixed(1) + ' 米';
    if (this.bankEl) {
      const bDeg = nodeBank(n);
      this.bankEl.value = bDeg;
      this.bankEl.disabled = this.sel === 0;
      this.bankOut.textContent = (bDeg > 0 ? '+' : '') + bDeg.toFixed(0) + '°';
    }
    this.segEl.value = seg.id;
    this.insertBtn.setAttribute('aria-disabled', this.nodes.length >= this.rule.nodes[1] ? 'true' : 'false');
    this.removeBtn.setAttribute('aria-disabled', this.sel === 0 || this.nodes.length <= this.rule.nodes[0] ? 'true' : 'false');
    const st = trackStats(this.kind, this.nodes, this.view.samples[this.kind === 'coaster' ? 'flume' : 'coaster'], S.park.scenery);
    const statRows = [
      ['全长', Math.round(st.length) + ' 米'],
      ['最大落差', st.drop.toFixed(1) + ' 米'],
      ['最高时速', st.ok ? Math.round(st.maxSpeed * 3.6) + ' km/h' : '—'],
      ['一圈', st.ok ? st.duration.toFixed(0) + ' 秒' : '—'],
      ['峰值G力', st.ok ? `${st.maxVerticalG}G / 侧${st.maxLateralG}G` : '—'],
      ['抛物失重', `${st.airtimeCount || 0} 次${st.nearMissCount ? ` · 擦肩${st.nearMissCount}` : ''}`],
    ];
    this.statsEl.replaceChildren(...statRows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
    this.ratingEl.replaceChildren(ratingBars(this.view.rating(this.kind, { [this.kind]: this.samples }, st)));
    if (!quiet || !this.tipEl.textContent) this.setTip(this.tested ? '🟢 试车通过，可以开园迎客' : '还没试车：改完点「试车检定」', this.tested ? 'ok' : '');
    this.drawChart(simulate(this.kind, this.nodes, this.samples));
  }
  syncHandles() {
    const ud = this.handles.userData;
    if (ud.count === this.nodes.length && ud.sel === this.sel) {
      this.nodes.forEach(([x, z, y], i) => {
        const [m, pole, label] = this.handles.children.slice(i * 3, i * 3 + 3);
        m.position.set(x, y, z); pole.position.set(x, (y - 1) / 2, z); pole.scale.y = y + 1; label.position.set(x, y + 1.9, z);
      });
      return;
    }
    disposeSceneResources(this.handles); this.handles.clear();
    this.nodes.forEach((_, i) => {
      const on = i === this.sel, m = sph(on ? 1.15 : 0.82, glow(i === 0 ? '#ffd46a' : on ? '#ffffff' : '#ff8fa3', i === 0 ? '#ffb52e' : '#ff5f8f', 0.75, 1.8));
      m.userData.node = i;
      if (on) m.add(torus(1.45, 0.08, glow('#fff6c8', '#ffd46a', 0.9, 2.2), 0, 0, 0, { rx: Math.PI / 2, cast: false }));
      const pole = cyl(0.08, 0.08, 1, mat('#ffffff', { opacity: 0.65 }), 0, -0.5, 0, { seg: 6, cast: false });
      const label = textPlane(String(i), { size: 48, height: 1.1, color: '#ffffff', bg: on ? '#ff5f8f' : 'rgba(90,64,80,0.75)' });
      label.userData.billboard = true;
      this.handles.add(m, pole, label);
    });
    ud.count = this.nodes.length; ud.sel = this.sel;
    this.syncHandles();
  }
  setTip(text, state = '') { this.tipEl.textContent = text; this.tipEl.dataset.state = state; }
  drawChart(sim = null, upto = Infinity) {
    const c = this.chart, g = c.getContext('2d'), all = this.samples.length;
    g.clearRect(0, 0, c.width, c.height);
    if (!all) return;
    g.fillStyle = 'rgba(255, 179, 198, 0.28)';
    g.beginPath(); g.moveTo(0, c.height);
    for (let i = 0; i < all; i++) {
      const x = (i / all) * c.width, y = c.height - (this.samples[i].y / this.rule.y[1]) * (c.height - 10) - 3;
      g.lineTo(x, y);
    }
    g.lineTo(c.width, c.height); g.closePath(); g.fill();
    if (!sim) return;
    g.strokeStyle = sim.ok ? '#3f9a6a' : '#e05a5a'; g.lineWidth = 2.2; g.beginPath();
    const n = Math.min(sim.speeds.length, upto);
    for (let i = 0; i < n; i++) { const x = (i / all) * c.width, y = c.height - (sim.speeds[i] / 30) * (c.height - 6) - 3; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  runTest() {
    if (this.test || !this.el.isConnected) return;
    this.drag = null;
    this.controls.end();
    const result = checkTrack(this.kind, this.nodes, this.samples);
    if (!result.sim) {
      const first = result.issues[0];
      this.sel = first.node; this.rebuild(true); this.setTip('🔴 ' + first.text, 'bad'); audio.sfx('error');
      return;
    }
    const sim = result.sim, car = sandbagCar();
    this.view.scene.add(car);
    this.test = { car, sim, ok: result.ok, s: 0, idx: 0, back: 0, stop: result.ok ? this.samples.length - 1 : sim.stallAt, tip: result.issues[0] };
    this.controls.sync();
    this.setTip('大喵沙袋测试车出发……', ''); audio.sfx('go');
  }
  stepTest(dt) {
    const t = this.test, S2 = this.samples;
    if (t.idx < t.stop) {
      t.s += (t.sim.speeds[t.idx] || 2) * dt * 2.5;
      t.idx = Math.min(t.stop, Math.floor(t.s / S2.total * S2.length));
    } else if (!t.ok && t.back < 1.2) { t.back += dt; t.idx = Math.max(0, t.stop - Math.round(t.back * 12)); }
    else return this.finishTest();
    const p = S2[t.idx];
    t.car.position.set(p.x, p.y + 0.1, p.z);
    t.car.lookAt(p.x + p.tx, p.y + p.ty + 0.1, p.z + p.tz); t.car.rotateY(Math.PI);
    this.drawChart(t.sim, t.idx + 1);
  }
  finishTest() {
    const t = this.test;
    t.car.removeFromParent(); disposeSceneResources(t.car);
    this.test = null;
    this.controls.sync();
    if (t.ok) { this.tested = true; this.setTip(`🟢 试车通过！一圈 ${t.sim.duration.toFixed(0)} 秒，最高 ${Math.round(t.sim.maxSpeed * 3.6)} km/h，可以开园迎客`, 'ok'); audio.sfx('success'); }
    else { this.sel = t.tip.node; this.rebuild(true); this.setTip('🔴 ' + t.tip.text, 'bad'); audio.sfx('fail'); }
    this.drawChart(t.sim);
  }
  update(dt) {
    if (this.test) this.stepTest(dt);
    this.cam.apply();
    for (const o of this.handles.children) if (o.userData.billboard) o.quaternion.copy(this.view.camera.quaternion);
  }
  pointer(kind, x, y) {
    if (kind === 'down') {
      this.handles.updateMatrixWorld(true);
      const node = app.ray(x, y).intersectObjects(this.handles.children.filter((o) => o.userData.node !== undefined))[0]?.object.userData.node;
      if (node !== undefined) { this.sel = node; this.rebuild(true); this.drag = node > 0 && !this.test ? { node, moved: false } : null; return; }
      this.drag = { pan: true, x, y };
      return;
    }
    if (kind === 'move' && this.drag) {
      if (this.drag.pan) { this.cam.pan(x - this.drag.x, y - this.drag.y); this.drag.x = x; this.drag.y = y; return; }
      const p = groundAt(x, y);
      if (p) { this.drag.moved = true; this.edit(moveNode(this.kind, this.nodes, this.drag.node, p.x, p.z), this.drag.node, true, this.drag); }
      return;
    }
    if (kind === 'up') { this.drag = null; this.controls.end(); }
  }
  wheel(dy) {
    if (this.sel > 0 && !this.test) this.edit(setHeight(this.kind, this.nodes, this.sel, this.nodes[this.sel][2] - Math.sign(dy) * 0.5), this.sel, true);
    else this.cam.zoom(dy);
  }
  key(e, down) {
    if (!down) return false;
    if (this.controls.key(e)) return true;
    if (e.code === 'Escape') { this.close(true); return true; }
    return false;
  }
  async requestDiscard() {
    if (!this.el.isConnected || this.view.editor !== this) return;
    if (!this.controls.dirty() && !this.test) return this.close(false);
    const source = S, before = this.nodes;
    const yes = await ui.confirm('放弃这次造轨？', '本次修改和试车进度将丢失，原先保存的线路不变。', '放弃修改', { focusCancel: true });
    if (!yes || source !== S || before !== this.nodes || this.view.editor !== this || !this.el.isConnected) return;
    this.close(false);
  }
  close(keep) {
    if (!this.el.isConnected || this.view.editor !== this) return false;
    if (this.test) this.finishTest();
    if (keep) {
      const res = saveTrack(S, this.kind, this.nodes, this.tested);
      if (!res.ok) {
        this.setTip(res.message + '，线路未保存，请检查后重试。', 'bad');
        return false;
      }
      save();
    }
    this.handles.removeFromParent(); disposeSceneResources(this.handles);
    this.el.remove();
    this.view.closeEditor(this.kind);
    if (keep) ui.toast(this.tested ? `${this.rule.name}已经可以开园了` : `${this.rule.name}保存了，试车通过才能上座`, { dedupeKey: 'park-build' });
  }
}
