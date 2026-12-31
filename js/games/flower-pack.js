// 两台设备联机，房主收花，搭档只接收花材与订单。同步、计时和提交均由 PackStationGame 负责。
import { THREE } from '../core/kit.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { squashPulse } from '../core/util.js';
import { PackStationGame } from './pack-station.js';
import { FlowerPackHud } from './flower-pack-hud.js';
import { BENCH_Y, buildFloristTable, buildStem, seatStem, foldPaper, finishBow, pinCard } from './flower-pack-scene.js';
import {
  PACK_STEP_INFO, PACK_CARDS, PACK_PREFER_WRAP, FOLD_TIME, TRIM_SPEED, TRIM_ZONE, TIE_SPEED, TIE_ZONE,
  arrangeStems, scoreArrange, pingPong, scoreZone, foldSequence, scoreFolds, scoreCard, packPoints,
} from '../shared/flower-pack.js';

export class FlowerPackGame extends PackStationGame {
  constructor(game, room) {
    super(game, room, {
      shopId: 'flower', stepInfo: PACK_STEP_INFO, roomTitle: '联机打包', unit: '花礼',
      abilityToast: '金剪已发给房主，清障并绽放花瓣连消',
      statKey: 'flower_pack', focus: new THREE.Vector3(.26, BENCH_Y + .44, -.16),
    });
  }

  build() { buildFloristTable(this); }

  newResult(job) { return { id: job.id, wrap: 'paper', card: null, steps: { arrange: 0, trim: 0, wrap: 0, tie: 0, card: 0 } }; }

  startJob(job) {
    this.stems = arrangeStems(job); this.picked = 0; this.mistakes = 0;
    this.folds = foldSequence(job.id); this.foldAt = 0; this.foldHits = 0; this.wrapChosen = false;
    this.buildStems();
    squashPulse(this.passWindow, .12);
    fx.petals(this.scene, new THREE.Vector3(-2.1, BENCH_Y + .55, -1.9), 5);
  }

  clearJob() {
    for (const part of [this.bouquet, this.stemTray, this.paper, this.ribbon, this.cardMesh]) this.clearGroup(part);
    this.stemEls = [];
  }

  onSkipStep(id) {
    if (id === 'arrange') {
      this.stems.forEach((stem, idx) => { if (!stem.placed) seatStem(this, idx); });
    }
    if (id === 'wrap') {
      this.wrapChosen = true;
      this.result.wrap = PACK_PREFER_WRAP[this.job?.use] || 'paper';
      this.foldAt = this.foldHits = 3;
      this.clearGroup(this.paper);
      foldPaper(this, this.result.wrap, 3);
    }
    if (id === 'tie') finishBow(this);
    if (id === 'card') {
      this.result.card = this.job?.use || 'birthday';
      pinCard(this, PACK_CARDS.find(c => c.id === this.result.card) || PACK_CARDS[0]);
    }
  }

  points(steps) { return packPoints(steps); }

  buildStems() {
    this.clearJob();
    const order = this.stems.map((_, i) => i).sort((a, b) => ((a * 7 + this.job.id.length) % 5) - ((b * 7 + this.job.id.length) % 5));
    order.forEach((idx, k) => {
      const plant = buildStem(this.stems[idx], (k - (order.length - 1) / 2) * .61);
      this.stemTray.add(plant);
      this.stemEls[idx] = plant;
    });
  }

  handleKey(id, key) {
    if (id === 'arrange' && /^n\d$/.test(key)) this.pickStem(this.arrangeChoices()[Number(key.slice(1)) - 1]);
    else if (id === 'trim' && key === 'go') this.cut();
    else if (id === 'wrap') {
      if (!this.wrapChosen) { if (key === 'n1') this.chooseWrap('paper'); else if (key === 'n2') this.chooseWrap('box'); }
      else if (['left', 'right', 'up'].includes(key)) this.fold(key);
    } else if (id === 'tie' && key === 'go') this.tie();
    else if (id === 'card' && /^n[1-3]$/.test(key)) this.chooseCard(PACK_CARDS[Number(key.slice(1)) - 1].id);
  }

  arrangeChoices() {
    return this.stems.map((s, i) => ({ s, i, at: this.stemEls[i]?.position.x ?? i })).filter((x) => !x.s.placed).sort((a, b) => a.at - b.at).map((x) => x.i);
  }

  pickStem(idx) {
    const stem = this.stems[idx];
    if (!stem || stem.placed) return;
    const expectMain = this.picked === 0;
    if (expectMain !== (stem.kind === 'main')) {
      this.mistakes++; audio.sfx('error');
      this.floatAt(this.cfg.focus.clone(), expectMain ? '先放主花在中间' : '主花已经放好了', 'bad');
      this.renderPanel(); return;
    }
    seatStem(this, idx);
    squashPulse(this.holder, 0.08);
    fx.petals(this.scene, this.cfg.focus, 3);
    audio.sfx('pop', 2);
    if (this.picked === this.stems.length) this.finishStep(scoreArrange(this.mistakes));
    else this.renderPanel();
  }

  cut() {
    const sc = scoreZone(pingPong(this.stepT, TRIM_SPEED), TRIM_ZONE);
    audio.sfx(sc >= 1 ? 'harvest' : 'remove');
    squashPulse(this.holder, 0.09);
    fx.burst(this.scene, this.cfg.focus, {
      n: 8, shape: 'petal', colors: ['#6fbf73', '#8fd9a8', '#b9ebc3'], speed: 1.8, up: 2.2, life: 0.7, size: 0.7,
    });
    this.finishStep(sc);
  }

  chooseWrap(wrap) {
    this.wrapChosen = true; this.result.wrap = wrap; this.stepT = 0; this.foldAt = 0;
    foldPaper(this, wrap, 0);
    audio.sfx('paper');
    this.renderPanel();
  }

  fold(dir) {
    const ok = dir === this.folds[this.foldAt] && this.stepT <= FOLD_TIME;
    if (ok) { this.foldHits++; audio.sfx('paper', this.foldAt * 2); squashPulse(this.holder, 0.07); } else audio.sfx('error');
    this.foldAt++; this.stepT = 0;
    foldPaper(this, this.result.wrap, this.foldAt);
    if (this.foldAt >= 3) this.finishStep(scoreFolds(this.foldHits));
    else this.renderPanel();
  }

  tie() {
    const sc = scoreZone(pingPong(this.stepT, TIE_SPEED), TIE_ZONE);
    finishBow(this);
    squashPulse(this.holder, 0.1);
    fx.hearts(this.scene, this.cfg.focus, 4);
    audio.sfx(sc >= 1 ? 'harvest' : 'pop');
    this.finishStep(sc);
  }

  chooseCard(id) {
    this.result.card = id;
    pinCard(this, PACK_CARDS.find(c => c.id === id));
    audio.sfx('paper');
    squashPulse(this.holder, 0.08);
    this.finishStep(scoreCard(id, this.job.use));
  }

  createStationPanel() {
    this.florist = new FlowerPackHud(this);
    this.actionsEl = this.florist.actions;
    return [this.florist.panel];
  }

  renderPanel() { this.florist?.render(); }

  setMeterPosition(position, meter) { this.florist.showTiming(position, meter.zone); }

  meterFor(id) {
    if (id === 'trim') return { zone: TRIM_ZONE, speed: TRIM_SPEED };
    if (id === 'tie') return { zone: TIE_ZONE, speed: TIE_SPEED };
    return null;
  }

  tickStep(id) {
    if (id === 'arrange') this.florist.alignStems();
    if (id === 'wrap' && this.wrapChosen) {
      if (this.stepT > FOLD_TIME && this.foldAt < 3) this.fold('timeout');
      else this.florist.foldTime(this.stepT);
    }
    this.bouquet.rotation.y = Math.sin(this.elapsed * .8) * .11;
  }
}
