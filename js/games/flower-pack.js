// 花语小筑 · 两台设备联机的 P2 打包台（3D）。通用的房间同步、面板、计时与结算在 pack-station.js。
// P2 在自己设备上只看到房主（P1）送来的花材，不看整张棋盘；每份花礼按五步打包：
// 理花 → 修剪 → 包纸 → 系丝带 → 贴卡，完成后把各步完成度交给房主，房主按品质给客人交付并加成。
import { THREE, cbox, box, cyl, group, sph, torus, textPlane } from '../core/kit.js';
import { flowerModel } from '../models/items.js';
import { buildRoom, roomLights, wallWindow, shelf, plantPot } from './common.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, squashPulse } from '../core/util.js';
import { mergeIco } from '../core/icons.js';
import { PackStationGame } from './pack-station.js';
import {
  PACK_STEP_INFO, PACK_CARDS, PACK_PREFER_WRAP, FOLD_TIME, TRIM_SPEED, TRIM_ZONE, TIE_SPEED, TIE_ZONE,
  arrangeStems, scoreArrange, pingPong, scoreZone, foldSequence, scoreFolds, scoreCard, packPoints,
} from '../shared/flower-pack.js';

const USE_NAME = { birthday: '🎂生日', visit: '🍵探望', confess: '💌告白' };
const WRAP_INFO = { paper: { name: '素纸', icon: '📦', color: '#f6ead8' }, box: { name: '缎带礼盒', icon: '🎀', color: '#ff9fbd' } };
const FOLD_ICON = { left: '←', right: '→', up: '↑' };
const MODEL_T = { lily: 'daisy', hydrangea: 'bluebell', hyd: 'bluebell', sun: 'sunflower', lav: 'lavender' };
const BENCH_Y = 0.92;

export class FlowerPackGame extends PackStationGame {
  constructor(game, room) {
    super(game, room, {
      shopId: 'flower', stepInfo: PACK_STEP_INFO, title: '📦 P2 包装台', roomTitle: '联机打包', unit: '花礼',
      waitText: '等房主送来花材…', emptyText: '传送筐空着 · 房主集齐花束后自动送到这里',
      ability: '✂️金剪·共用', abilityCd: '✂️金剪', abilityToast: '✂️ 金剪已发给房主：清障并绽放花瓣连消',
      statKey: 'flower_pack', focus: new THREE.Vector3(0, BENCH_Y + 0.6, -0.75),
    });
  }

  build() {
    const sc = this.scene;
    buildRoom(sc, { w: 18, d: 12, z0: -6.5, floorA: '#f3f8ef', floorB: '#e3f0dc', wall: '#fbf3ec', trim: '#cfe7c6' });
    roomLights(sc, { sun: 2.2 });
    for (const x of [-4.2, 4.2]) { const w = wallWindow(2.4, 2.2, '#d9f0cf'); w.position.set(x, 3.4, -6.45); sc.add(w); }
    const sh = shelf(3.4, [plantPot(), plantPot('#f6a9c0'), plantPot('#c8b6ff')]);
    sh.position.set(0, 2.2, -6.2); sc.add(sh);
    // 跨屏联机实景传递窗与滑篮：让 P2 能从后景传菜口看到 P1 花房递来的花束
    this.passWindow = group(-2.3, BENCH_Y + 0.05, -2.15);
    this.passWindow.add(
      cbox(1.25, 0.14, 0.85, '#d8b08c', 0, 0.07, 0, { r: 0.04 }),
      cbox(1.08, 0.22, 0.68, '#f5e6d3', 0, 0.18, 0, { r: 0.05 }),
    );
    sc.add(this.passWindow);
    // 包装台：宽木台面 + 左后角纸卷 + 右后角丝带线轴 + 中央花束托
    sc.add(box(7.2, BENCH_Y, 2.6, '#c99a6e', 0, 0, -0.6, { r: 0.08 }));
    sc.add(box(7.4, 0.1, 2.8, '#f2dcc2', 0, BENCH_Y, -0.6, { r: 0.04 }));
    for (const [i, c] of ['#f6ead8', '#ff9fbd', '#bfe3f7'].entries()) {
      const roll = cyl(0.11, 0.11, 0.9, c, 0, 0, 0, { seg: 14 });
      roll.rotation.z = Math.PI / 2; roll.position.set(-2.6, BENCH_Y + 0.21, -1.55 + i * 0.28); sc.add(roll);
    }
    for (const [i, c] of ['#ff6f9f', '#ffd76a', '#8fd9a8'].entries()) sc.add(cyl(0.16, 0.16, 0.18, c, 2.3 + i * 0.4, BENCH_Y + 0.1, -1.5, { seg: 16 }));
    this.holder = group(0, BENCH_Y + 0.1, -0.75);
    this.holder.add(cyl(0.34, 0.26, 0.24, '#e8dccd', 0, 0, 0, { seg: 18 }));
    sc.add(this.holder);
    this.bouquet = group(0, 0.2, 0); this.holder.add(this.bouquet);
    // 散放在台面上的花枝区（理花步骤会把它们一枝枝放进花束托）
    this.stemTray = group(1.05, BENCH_Y + 0.1, -0.7); sc.add(this.stemTray);
    // 剪刀、包装纸、丝带、卡片：按步骤显隐
    this.scissors = group(1.3, BENCH_Y + 0.15, -0.75);
    const bladeA = cbox(0.58, 0.032, 0.055, '#c9ced6', 0.18, 0.008, 0.015, { r: 0.015 });
    const bladeB = cbox(0.58, 0.032, 0.055, '#b6bcc6', 0.18, -0.008, -0.015, { r: 0.015 });
    this.scissors.add(bladeA, bladeB, torus(0.1, 0.03, '#ff9fbd', -0.18, 0, 0.08), torus(0.1, 0.03, '#ff9fbd', -0.18, 0, -0.08));
    this.scissors.userData = { bladeA, bladeB };
    this.scissors.visible = false; sc.add(this.scissors);
    this.paper = group(0, 0, 0); this.holder.add(this.paper);
    this.ribbon = torus(0.3, 0.05, '#ff6f9f', 0, 0.55, 0); this.ribbon.rotation.x = Math.PI / 2; this.ribbon.visible = false; this.holder.add(this.ribbon);
    this.cardMesh = group(0.5, 0.75, 0.28); this.cardMesh.visible = false; this.holder.add(this.cardMesh);
    this.camera.position.set(0, 6.4, 4.6);
    this.camera.lookAt(0, BENCH_Y + 0.3, -0.35);
  }

  // ——— 一份花礼的开始与清理 ———
  newResult(job) { return { id: job.id, wrap: 'paper', card: null, steps: { arrange: 0, trim: 0, wrap: 0, tie: 0, card: 0 } }; }
  startJob(job) {
    this.stems = arrangeStems(job); this.picked = 0; this.mistakes = 0;
    this.folds = foldSequence(job.id); this.foldAt = 0; this.foldHits = 0; this.wrapChosen = false;
    this.buildStems();
    if (this.passWindow) {
      squashPulse(this.passWindow, 0.12);
      fx.petals(this.scene, new THREE.Vector3(-2.1, BENCH_Y + 0.55, -1.9), 5);
    }
  }
  clearJob() {
    this.clearGroup(this.bouquet); this.clearGroup(this.stemTray); this.clearGroup(this.paper); this.clearGroup(this.cardMesh);
    this.ribbon.visible = false; this.cardMesh.visible = false; this.scissors.visible = false;
  }
  onStepEnter(id) { if (id === 'trim') this.scissors.visible = true; }
  onSkipStep(id) {
    if (id === 'arrange') {
      this.stems.forEach((stem, idx) => {
        if (stem.placed) return;
        stem.placed = true;
        this.picked++;
        const m = this.stemEls[idx];
        if (m) {
          this.stemTray.remove(m);
          m.rotation.set(0, 0, stem.kind === 'main' ? 0 : -stem.slot * 0.22);
          m.position.set(stem.slot * 0.12, stem.kind === 'main' ? 0.08 : 0, 0);
          this.bouquet.add(m);
        }
      });
    } else if (id === 'trim') {
      this.scissors.visible = false;
    } else if (id === 'wrap') {
      const wrap = PACK_PREFER_WRAP[this.job?.use] || 'paper';
      this.wrapChosen = true;
      this.result.wrap = wrap;
      this.foldAt = 3;
      this.foldHits = 3;
      this.clearGroup(this.paper);
      const cone = cyl(0.55, 0.12, 0.9, WRAP_INFO[wrap].color, 0, -0.05, 0, { seg: 18, opacity: 0.92 });
      cone.scale.set(1, 1, 1);
      this.paper.add(cone);
    } else if (id === 'tie') {
      this.ribbon.visible = true;
      this.ribbon.material = this.ribbon.material.clone();
      this.ribbon.material.color.set(this.result.wrap === 'box' ? '#ff4f8b' : '#d9a86a');
    } else if (id === 'card') {
      const cardId = this.job?.use || 'birthday';
      this.result.card = cardId;
      this.cardMesh.visible = true;
      this.clearGroup(this.cardMesh);
      this.cardMesh.add(cbox(0.36, 0.26, 0.02, '#fffaf3', 0, 0, 0, { r: 0.02 }));
      const cardObj = PACK_CARDS.find((c) => c.id === cardId) || PACK_CARDS[0];
      const t = textPlane(cardObj.text, { color: '#d9567f', height: 0.07, size: 36 });
      t.position.z = 0.02;
      this.cardMesh.add(t);
    }
  }
  points(steps) { return packPoints(steps); }
  stemModel(stem) {
    if (stem.kind === 'main') { const m = flowerModel(MODEL_T[stem.t] || stem.t); m.scale.setScalar(0.7); return m; }
    const g = group();
    g.add(cyl(0.025, 0.03, 0.6, '#6fbf73', 0, 0, 0, { seg: 6 }), sph(0.11, '#8fd9a8', 0.06, 0.62, 0), sph(0.08, '#b9ebc3', -0.07, 0.5, 0.03));
    return g;
  }
  buildStems() {
    this.clearJob();
    // 台面上的花枝打乱摆放（显示顺序与点选顺序无关）
    const order = this.stems.map((_, i) => i).sort((a, b) => ((a * 7 + this.job.id.length) % 5) - ((b * 7 + this.job.id.length) % 5));
    this.stemEls = [];
    order.forEach((idx, k) => {
      const m = this.stemModel(this.stems[idx]);
      m.rotation.z = Math.PI / 2.2;
      m.position.set(k * 0.45, 0.05, (k % 2) * 0.28 - 0.1);
      m.userData.stem = idx;
      this.stemTray.add(m);
      this.stemEls[idx] = m;
    });
  }

  // ——— 操作 ———
  handleKey(id, key) {
    if (id === 'arrange' && /^n\d$/.test(key)) this.pickStem(this.arrangeChoices()[Number(key.slice(1)) - 1]);
    else if (id === 'trim' && key === 'go') this.cut();
    else if (id === 'wrap') {
      if (!this.wrapChosen) { if (key === 'n1') this.chooseWrap('paper'); else if (key === 'n2') this.chooseWrap('box'); }
      else if (['left', 'right', 'up'].includes(key)) this.fold(key);
    } else if (id === 'tie' && key === 'go') this.tie();
    else if (id === 'card' && /^n[1-3]$/.test(key)) this.chooseCard(PACK_CARDS[Number(key.slice(1)) - 1].id);
  }
  // 理花按钮按台面摆放顺序列出，避免一眼看出答案
  arrangeChoices() {
    return this.stems.map((s, i) => ({ s, i, at: this.stemEls[i]?.position.x ?? i })).filter((x) => !x.s.placed).sort((a, b) => a.at - b.at).map((x) => x.i);
  }
  pickStem(idx) {
    if (idx === undefined) return;
    const stem = this.stems[idx];
    // 正确顺序：先主花，其后配花任意
    const expectMain = this.picked === 0;
    if (expectMain !== (stem.kind === 'main')) {
      this.mistakes++; audio.sfx('error');
      this.floatAt(new THREE.Vector3(0, BENCH_Y + 1.4, -0.75), expectMain ? '先放主花在中间' : '主花已经放好了', 'bad');
      this.renderPanel(); return;
    }
    stem.placed = true; this.picked++;
    const m = this.stemEls[idx];
    this.stemTray.remove(m);
    m.rotation.set(0, 0, stem.kind === 'main' ? 0 : -stem.slot * 0.22);
    m.position.set(stem.slot * 0.12, stem.kind === 'main' ? 0.08 : 0, 0);
    this.bouquet.add(m);
    squashPulse(this.holder, 0.08);
    fx.petals(this.scene, new THREE.Vector3(0, BENCH_Y + 0.55, -0.75), 3);
    audio.sfx('pop', 2);
    if (this.picked === this.stems.length) this.finishStep(scoreArrange(this.mistakes));
    else this.renderPanel();
  }
  cut() {
    const sc = scoreZone(pingPong(this.stepT, TRIM_SPEED), TRIM_ZONE);
    audio.sfx(sc >= 1 ? 'harvest' : 'remove');
    squashPulse(this.holder, 0.09);
    fx.burst(this.scene, new THREE.Vector3(0, BENCH_Y + 0.35, -0.75), {
      n: 8, shape: 'petal', colors: ['#6fbf73', '#8fd9a8', '#b9ebc3'], speed: 1.8, up: 2.2, life: 0.7, size: 0.7,
    });
    this.scissors.visible = false;
    this.finishStep(sc);
  }
  chooseWrap(wrap) {
    this.wrapChosen = true; this.result.wrap = wrap; this.stepT = 0; this.foldAt = 0;
    this.clearGroup(this.paper);
    const cone = cyl(0.55, 0.12, 0.9, WRAP_INFO[wrap].color, 0, -0.05, 0, { seg: 18, opacity: 0.92 });
    cone.scale.set(1, 0.1, 1);
    this.paper.add(cone);
    audio.sfx('paper');
    this.renderPanel();
  }
  fold(dir) {
    const ok = dir === this.folds[this.foldAt] && this.stepT <= FOLD_TIME;
    if (ok) { this.foldHits++; audio.sfx('paper', this.foldAt * 2); squashPulse(this.holder, 0.07); } else audio.sfx('error');
    this.foldAt++; this.stepT = 0;
    const cone = this.paper.children[0];
    if (cone) cone.scale.y = 0.1 + 0.3 * this.foldAt;
    if (this.foldAt >= 3) this.finishStep(scoreFolds(this.foldHits));
    else this.renderPanel();
  }
  tie() {
    const sc = scoreZone(pingPong(this.stepT, TIE_SPEED), TIE_ZONE);
    this.ribbon.visible = true;
    this.ribbon.material = this.ribbon.material.clone();
    this.ribbon.material.color.set(this.result.wrap === 'box' ? '#ff4f8b' : '#d9a86a');
    squashPulse(this.holder, 0.1);
    fx.hearts(this.scene, new THREE.Vector3(0, BENCH_Y + 0.65, -0.75), 4);
    audio.sfx(sc >= 1 ? 'harvest' : 'pop');
    this.finishStep(sc);
  }
  chooseCard(id) {
    this.result.card = id;
    this.cardMesh.visible = true;
    this.clearGroup(this.cardMesh);
    this.cardMesh.add(cbox(0.36, 0.26, 0.02, '#fffaf3', 0, 0, 0, { r: 0.02 }));
    const t = textPlane(PACK_CARDS.find((c) => c.id === id).text, { color: '#d9567f', height: 0.07, size: 36 });
    t.position.z = 0.02; this.cardMesh.add(t);
    audio.sfx('paper');
    squashPulse(this.holder, 0.08);
    this.finishStep(scoreCard(id, this.job.use));
  }

  // ——— 面板 ———
  jobLine(job) {
    const prefer = PACK_PREFER_WRAP[job.use];
    return [
      ...job.items.map((it) => h('img', { class: 'bento-tile', src: mergeIco(MODEL_T[it.t] || it.t, it.lv), alt: '' })),
      h('em', { class: 'bento-stat-bar bento-row-card' }, `${USE_NAME[job.use]}${job.who ? ' · 送给' + job.who : ''} · 偏爱${WRAP_INFO[prefer].name}`),
    ];
  }
  meterFor(id) {
    if (id === 'trim') return { zone: TRIM_ZONE, speed: TRIM_SPEED };
    if (id === 'tie') return { zone: TIE_ZONE, speed: TIE_SPEED };
    return null;
  }
  actionsFor(id) {
    const prefer = PACK_PREFER_WRAP[this.job.use];
    if (id === 'arrange') {
      const acts = this.arrangeChoices().map((idx, k) => {
        const s = this.stems[idx];
        return this.btn(h('span', { class: 'bento-row-card' }, `${k + 1} `, s.kind === 'main' ? h('img', { src: mergeIco(MODEL_T[s.t] || s.t, 3), alt: '主花' }) : '🌿'), 'n' + (k + 1), { class: 'bento-tile', title: s.kind === 'main' ? '主花' : '配花' });
      });
      if (this.mistakes) acts.push(h('span', { class: 'fpk-note bento-stat-bar' }, `放错 ${this.mistakes} 次`));
      return acts;
    }
    if (id === 'trim') return [this.btn('✂️ 剪 (空格)', 'go', { class: 'bento-tile' })];
    if (id === 'wrap') {
      return this.wrapChosen
        ? [h('span', { class: 'fpk-folds bento-stat-bar bento-row-card' }, ...this.folds.map((d, i) => h('b', { class: (i < this.foldAt ? 'done ' : i === this.foldAt ? 'on ' : '') + 'bento-tile' }, FOLD_ICON[d]))),
          this.btn('←', 'left', { class: 'bento-tile' }), this.btn('↑', 'up', { class: 'bento-tile' }), this.btn('→', 'right', { class: 'bento-tile' })]
        : ['paper', 'box'].map((w, i) => this.btn(`${i + 1} ${WRAP_INFO[w].icon}${WRAP_INFO[w].name}${w === prefer ? ' ★' : ''}`, 'n' + (i + 1), { class: 'bento-tile' }));
    }
    if (id === 'tie') return [this.btn('🎀 系 (空格)', 'go', { class: 'bento-tile' })];
    if (id === 'card') return PACK_CARDS.map((c, i) => this.btn(`${i + 1} ${c.icon}${c.text}`, 'n' + (i + 1), { class: 'bento-tile' }));
    return [];
  }
  tickStep(id) {
    if (id === 'trim') {
      this.scissors.visible = true;
      this.scissors.position.y = BENCH_Y + 0.25 + pingPong(this.stepT, TRIM_SPEED) * 0.6;
      const snip = Math.sin(this.stepT * 14) * 0.22;
      if (this.scissors.userData?.bladeA) {
        this.scissors.userData.bladeA.rotation.y = snip;
        this.scissors.userData.bladeB.rotation.y = -snip;
      }
    } else if (id === 'wrap' && this.wrapChosen && this.stepT > FOLD_TIME && this.foldAt < 3) this.fold('timeout');
    this.bouquet.rotation.y = Math.sin(this.elapsed * 0.8) * 0.15;
  }
}
