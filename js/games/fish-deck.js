// 悠然钓场 · 两台设备联机的 P2 船甲板（3D）。通用的房间同步、面板、计时与结算在 pack-station.js。
// P2（船夫）在自己设备上只看到房主抓上船的真鱼，每条按五步处理：
// 抄网接鱼 → 解钩 → 量长度 → 分舱 → 记鱼谱，完成后交给房主，房主按品质给这条鱼追加收入。
import { THREE, cbox, cyl, torus, group, disposeSceneResources } from '../core/kit.js';
import { app } from '../core/app.js';
import { createAquariumFish } from '../models/aquarium-fish.js';
import { FISH } from '../shared/fish-catalog.js';
import { roomLights } from './common.js';
import { buildDeck, DECK_Y } from './fish-deck-scene.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { squashPulse } from '../core/util.js';
import { FishDeckHud } from './fish-deck-hud.js';
import { PackStationGame } from './pack-station.js';
import {
  DECK_STEP_INFO, DECK_HOLD_INFO, UNHOOK_TIME, NET_SPEED, NET_ZONE, MEASURE_SPEED, MEASURE_ZONE,
  unhookSequence, scoreUnhook, holdFor, scoreHold, scoreLog, logChoices, scoreZone, pingPong, deckPoints,
} from '../shared/fish-deck.js';

export class FishDeckGame extends PackStationGame {
  constructor(game, room) {
    super(game, room, {
      shopId: 'fish', stepInfo: DECK_STEP_INFO, roomTitle: '联机船夫', unit: '鱼',
      abilityToast: '已通知船长，摆钩时声呐聚鱼，拉回时协助收线',
      statKey: 'fish_deck', focus: new THREE.Vector3(0, DECK_Y + 0.7, -0.6),
    });
  }

  build() {
    const sc = this.scene;
    roomLights(sc, { sun: 2.05, hemi: 1.38 });
    this.holds = buildDeck(sc);
    DECK_HOLD_INFO.forEach((info, index) => this.tagStationPick(this.holds[info.id].parent, 'hold', index));
    this.board = group(0, DECK_Y, -0.6);
    this.board.add(
      cbox(2.42, 0.09, 0.89, '#af6539', 0, 0.04, 0, { r: 0.04 }),
      cbox(2.36, 0.045, 0.82, '#fff3ca', 0, 0.075, 0, { r: 0.02 }),
    );
    for (let k = 0; k <= 10; k++) this.board.add(cbox(0.02, 0.01, k % 5 ? 0.12 : 0.22, '#6e3b28', -1 + k * 0.2, 0.102, -0.24, { cast: false }));
    sc.add(this.board);
    this.fishSlot = group(0, 0.16, 0); this.board.add(this.fishSlot);
    this.ruler = cbox(0.04, 0.12, 0.8, '#ff4f8b', 0, 0.12, 0, { r: 0.01 }); this.ruler.visible = false; this.board.add(this.ruler);
    this.net = group(0, DECK_Y + 1.1, 0.35);
    const rim = torus(0.56, 0.025, '#fff0be', 0, 0.19, 0);
    rim.rotation.x = Math.PI / 2;
    const handle = cyl(0.032, 0.042, 1.1, '#a06742', 1.03, -0.36, -0.24, { seg: 8 });
    handle.rotation.set(0, 0.45, -Math.PI / 2);
    this.net.add(rim, handle, cyl(0.56, 0.31, 0.34, '#b6e9f5', 0, -0.15, 0, { seg: 18, opacity: 0.16 }));
    this.net.visible = false; sc.add(this.net);
    this.tagStationPick(this.net, 'net');
    this.tagStationPick(this.board, 'measure');
    this.camera.position.set(0, 7.2, 5.4);
    this.camera.lookAt(0, DECK_Y + 0.3, -0.7);
  }

  onResize(width, height) {
    // 将鱼置于弧盘上方，构图不随画布缩放漂移。
    const lift = height * 0.158;
    this.camera.zoom = 0.93;
    this.camera.setViewOffset(width, height, 0, lift, width, height);
  }

  newResult(job) { return { id: job.id, hold: 'ice', name: job.fish, steps: { net: 0, unhook: 0, measure: 0, hold: 0, log: 0 } }; }

  startJob(job) {
    this.clearJob();
    this.unhooks = unhookSequence(job.id); this.unhookAt = 0; this.unhookHits = 0;
    this.names = logChoices(job.id, job.fish, FISH.map((f) => f.id));
    const low = app.quality === 'low' || (app.mobile && app.quality !== 'high');
    const { mesh, animate } = createAquariumFish(job.fish, low, job.king ? 'legendary' : '');
    mesh.userData.animate = animate;
    mesh.scale.setScalar(job.king ? 1.04 : 0.9);
    mesh.rotation.x = job.fish === 'moon' ? 0 : -0.83;
    this.netFish = mesh;
    this.net.add(this.netFish); this.netFish.position.set(0, 0.2, 0);
    this.net.visible = true;
    this.dropArcT = 0.36;
    fx.burst(this.scene, new THREE.Vector3(-0.8, DECK_Y + 1.2, -3.2), {
      n: 8, colors: ['#bfe6ff', '#ffffff', '#ffe27a'], speed: 1.8, up: 2.4, life: 0.55, size: 0.55,
    });
  }

  clearJob() {
    if (this.netFish) {
      this.net.remove(this.netFish);
      disposeSceneResources(this.netFish);
      this.netFish = null;
    }
    this.clearGroup(this.fishSlot);
    this.net.visible = false; this.ruler.visible = false;
  }

  placeOnBoard() {
    this.net.visible = false;
    if (!this.netFish) return;
    this.fishSlot.add(this.netFish);
    this.netFish.position.set(0.08, 0.18, 0);
    this.netFish.rotation.z = 0;
    this.netFish = null;
  }

  placeInHold(target) {
    const fish = this.fishSlot.children[0];
    if (!fish || !target) return false;
    target.add(fish);
    fish.position.set(0.06, 0.73, 0);
    fish.scale.multiplyScalar(0.8);
    return true;
  }

  onStepEnter(id) { if (id === 'measure') this.ruler.visible = true; }

  onSkipStep(id) {
    if (id === 'net') {
      this.placeOnBoard();
    } else if (id === 'unhook') {
      this.unhookAt = 3;
      this.unhookHits = 3;
    } else if (id === 'measure') {
      this.ruler.visible = false;
    } else if (id === 'hold') {
      const hold = holdFor(this.job?.fish);
      this.result.hold = hold;
      this.placeInHold(this.holds[hold]);
    } else if (id === 'log') {
      this.result.name = this.job?.fish || this.result.name;
    }
  }

  points(steps) { return deckPoints(steps); }

  stationTargets() {
    // 抄网离开视野后不应截住量尺或鱼舱的点击。
    return super.stationTargets().filter(object => object.visible);
  }

  applyStationAction(source, swipeDir) {
    if (!source) return false;
    if (!this.playing || !this.job || source?.kind === 'act') return super.applyStationAction(source, swipeDir);
    const id = this.stepInfo[this.step]?.id;
    if (id === 'unhook' && swipeDir) this.press(swipeDir);
    else if (id === 'hold' && source.kind === 'hold') this.press('n' + (source.index + 1));
    else if (this.meterFor(id) && source.kind === id) this.press('go');
    else return false;
    return true;
  }

  handleKey(id, key) {
    if (id === 'net' && key === 'go') this.scoop();
    else if (id === 'unhook' && ['left', 'right', 'up', 'down'].includes(key)) this.unhook(key);
    else if (id === 'measure' && key === 'go') this.measure();
    else if (id === 'hold' && /^n[1-2]$/.test(key)) this.chooseHold(DECK_HOLD_INFO[Number(key.slice(1)) - 1].id);
    else if (id === 'log' && /^n[1-3]$/.test(key)) this.chooseName(this.names[Number(key.slice(1)) - 1]);
  }

  scoop() {
    const sc = scoreZone(pingPong(this.stepT, NET_SPEED), NET_ZONE);
    this.placeOnBoard();
    squashPulse(this.board, 0.09);
    fx.burst(this.scene, new THREE.Vector3(0, DECK_Y + 0.35, -0.6), {
      n: 10, colors: ['#bfe6ff', '#ffffff', '#7fc4f5'], speed: 1.9, up: 2.5, life: 0.65, size: 0.65,
    });
    audio.sfx(sc >= 1 ? 'harvest' : 'water');
    this.finishStep(sc);
  }

  unhook(dir) {
    const ok = dir === this.unhooks[this.unhookAt] && this.stepT <= UNHOOK_TIME;
    if (ok) { this.unhookHits++; audio.sfx('pop', 3); } else audio.sfx('error');
    const f = this.fishSlot.children[0];
    if (f) {
      squashPulse(f, 0.11);
      f.rotation.y = this.unhookAt % 2 ? 0.22 : -0.22;
    }
    fx.burst(this.scene, new THREE.Vector3(0, DECK_Y + 0.3, -0.6), {
      n: 4, colors: ['#bfe6ff', '#ffffff'], speed: 1.3, up: 1.8, life: 0.5, size: 0.55,
    });
    this.unhookAt++; this.stepT = 0;
    if (this.unhookAt >= 3) this.finishStep(scoreUnhook(this.unhookHits));
    else this.renderPanel();
  }

  measure() {
    const sc = scoreZone(pingPong(this.stepT, MEASURE_SPEED), MEASURE_ZONE);
    audio.sfx(sc >= 1 ? 'perfect' : 'pop');
    squashPulse(this.board, 0.07);
    this.ruler.visible = false;
    this.floatAt(this.cfg.focus.clone(), `📏 ${this.job.len} cm`, 'coin');
    this.finishStep(sc);
  }

  chooseHold(hold) {
    this.result.hold = hold;
    const target = this.holds[hold];
    if (this.placeInHold(target)) {
      squashPulse(target.parent, 0.1);
      fx.burst(this.scene, target.parent.position.clone().add(new THREE.Vector3(0, 0.55, 0)), {
        n: 10,
        colors: hold === 'live' ? ['#7fd6c2', '#bfe6ff', '#ffffff'] : ['#bfe6ff', '#e8f7ff', '#ffffff'],
        speed: 1.8,
        up: 2.4,
        life: 0.65,
        size: 0.65,
      });
    }
    audio.sfx('water');
    this.finishStep(scoreHold(hold, this.job.fish));
  }

  chooseName(id) {
    this.result.name = id;
    audio.sfx('tab');
    this.finishStep(scoreLog(id, this.job.fish));
  }

  clearHolds() {
    for (const cargo of Object.values(this.holds)) this.clearGroup(cargo);
  }

  createStationPanel() {
    this.deckHud = new FishDeckHud(this);
    this.actionsEl = this.deckHud.actions;
    return [this.deckHud.panel];
  }

  renderPanel() { this.deckHud?.render(); }

  setMeterPosition(position, meter) { this.deckHud.showTiming(position, meter.zone); }

  meterFor(id) {
    if (id === 'net') return { zone: NET_ZONE, speed: NET_SPEED };
    if (id === 'measure') return { zone: MEASURE_ZONE, speed: MEASURE_SPEED };
    return null;
  }

  tickStep(id, dt) {
    if (id === 'unhook') this.deckHud.showDirectionTime(this.stepT / UNHOOK_TIME);
    const fish = this.netFish || this.fishSlot.children[0];
    if (fish) fish.userData.animate(this.elapsed * 6, this.netFish ? 0.65 : 0.08, false, false);
    if (id === 'net' && this.net.visible) this.net.position.x = -1.2 + pingPong(this.stepT, NET_SPEED) * 2.4;
    else if (id === 'measure') this.ruler.position.x = -1 + pingPong(this.stepT, MEASURE_SPEED) * 2;
    else if (id === 'unhook' && this.stepT > UNHOOK_TIME && this.unhookAt < 3) this.unhook('timeout');
    if (this.netFish) {
      this.netFish.rotation.z = Math.sin(this.elapsed * 9) * 0.4;
      if (this.dropArcT > 0) {
        this.dropArcT = Math.max(0, this.dropArcT - dt);
        const k = this.dropArcT / 0.36;
        this.netFish.position.y = 0.2 + Math.sin(k * Math.PI) * 0.55;
        this.netFish.position.z = -k * 0.5;
      } else {
        this.netFish.position.set(0, 0.2, 0);
      }
    }
    this.board.rotation.z = Math.sin(this.elapsed * 1.6) * 0.018;
    const f = this.fishSlot.children[0];
    if (f) f.rotation.z = Math.sin(this.elapsed * 6) * 0.08;
  }

  dropJob() {
    super.dropJob();
    clearTimeout(this._holdClearTimer);
    this._holdClearTimer = setTimeout(() => { if (!this.dead) this.clearHolds(); }, 900);
  }

  onExit() {
    clearTimeout(this._holdClearTimer);
    super.onExit?.();
  }
}
