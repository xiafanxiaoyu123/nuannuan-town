// 悠然钓场 · 两台设备联机的 P2 船甲板（3D）。通用的房间同步、面板、计时与结算在 pack-station.js。
// P2（船夫）在自己设备上只看到房主抓上船的真鱼，每条按五步处理：
// 抄网接鱼 → 解钩 → 量长度 → 分舱 → 记鱼谱，完成后交给房主，房主按品质给这条鱼追加收入。
import { THREE, cbox, box, cyl, group } from '../core/kit.js';
import { fishModel } from '../models/items.js';
import { FISH } from '../shared/fish-catalog.js';
import { buildRoom, roomLights } from './common.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, squashPulse } from '../core/util.js';
import { fishIco } from '../core/icons.js';
import { PackStationGame } from './pack-station.js';
import {
  DECK_STEP_INFO, DECK_HOLD_INFO, UNHOOK_TIME, NET_SPEED, NET_ZONE, MEASURE_SPEED, MEASURE_ZONE,
  unhookSequence, scoreUnhook, holdFor, scoreHold, scoreLog, logChoices, scoreZone, pingPong, deckPoints,
} from '../shared/fish-deck.js';

const ARROW = { left: '←', right: '→', up: '↑', down: '↓' };
const DECK_Y = 0.5;
const fishName = (id) => FISH.find((f) => f.id === id)?.name || id;

export class FishDeckGame extends PackStationGame {
  constructor(game, room) {
    super(game, room, {
      shopId: 'fish', stepInfo: DECK_STEP_INFO, title: '🚤 P2 船甲板', roomTitle: '联机船夫', unit: '鱼',
      waitText: '等房主抓上鱼来…', emptyText: '甲板空着 · 房主金爪抓鱼上船后会送到这里',
      ability: '⚓声呐/助拉·共用', abilityCd: '⚓助拉', abilityToast: '⚓ 已通知房主：摆钩时声呐聚鱼，拉回时涡轮助拉',
      statKey: 'fish_deck', focus: new THREE.Vector3(0, DECK_Y + 0.7, -0.6),
    });
  }

  build() {
    const sc = this.scene;
    buildRoom(sc, { w: 20, d: 14, z0: -7, floorA: '#7fc4f5', floorB: '#6fb6e8', wall: '#cfeaff', trim: '#9fd3f5', bg: '#cfeaff' });
    roomLights(sc, { sun: 2.4 });
    // 船甲板：奶油暖木甲板 + 船舷 + 船尾双舱（活水 / 冰鲜）+ 中央量鱼板
    sc.add(box(8, DECK_Y, 4.2, '#c9965f', 0, 0, -0.8, { r: 0.12 }));
    for (let i = 0; i < 8; i++) sc.add(cbox(0.06, 0.02, 4.1, '#a77a4c', -3.5 + i, DECK_Y + 0.01, -0.8, { cast: false }));
    for (const sx of [-1, 1]) sc.add(box(8.2, 0.5, 0.2, '#f5f0e6', 0, DECK_Y, -0.8 + sx * 2.1, { r: 0.06 }));
    this.holds = {};
    DECK_HOLD_INFO.forEach((hd, i) => {
      const g = group(-2.6 + i * 5.2, DECK_Y, -2.0);
      g.add(box(1.5, 0.5, 1.1, '#8a6a55', 0, 0, 0, { r: 0.06 }), cbox(1.3, 0.06, 0.9, hd.color, 0, 0.5, 0, { r: 0.04, opacity: 0.9 }));
      sc.add(g); this.holds[hd.id] = g;
    });
    this.board = group(0, DECK_Y, -0.6);
    this.board.add(cbox(2.2, 0.08, 0.7, '#fff4e0', 0, 0.04, 0, { r: 0.03 }));
    for (let k = 0; k <= 10; k++) this.board.add(cbox(0.02, 0.01, k % 5 ? 0.12 : 0.22, '#6e3b28', -1 + k * 0.2, 0.09, -0.24, { cast: false }));
    sc.add(this.board);
    this.fishSlot = group(0, 0.16, 0); this.board.add(this.fishSlot);
    this.ruler = cbox(0.04, 0.12, 0.8, '#ff4f8b', 0, 0.12, 0, { r: 0.01 }); this.ruler.visible = false; this.board.add(this.ruler);
    this.net = group(0, DECK_Y + 1.6, 1.4);
    this.net.add(cyl(0.45, 0.25, 0.4, '#f6ead8', 0, 0, 0, { seg: 14, opacity: 0.75 }), cyl(0.03, 0.03, 1.4, '#8a6a55', 0.6, 0.1, 0, { seg: 6 }));
    this.net.visible = false; sc.add(this.net);
    // 远景房主游船与黄金声呐圈：体现跨屏同海湾协作空间感
    this.hostDockGroup = group(-3.2, 0.08, -5.2);
    this.hostDockGroup.add(
      box(3.4, 0.18, 1.3, '#f7dce5', 0, 0.22, 0, { r: 0.04 }),
      cyl(0.14, 0.14, 0.7, '#cfa37c', -1.2, 0, 0.45, { seg: 8 }),
      cyl(0.14, 0.14, 0.7, '#cfa37c', 1.2, 0, 0.45, { seg: 8 }),
      cyl(0.48, 0.48, 0.02, '#ffe27a', 2.4, 0.02, 0.6, { seg: 18, opacity: 0.65 }),
    );
    sc.add(this.hostDockGroup);
    this.camera.position.set(0, 7.2, 5.4);
    this.camera.lookAt(0, DECK_Y + 0.3, -0.7);
  }

  newResult(job) { return { id: job.id, hold: 'ice', name: job.fish, steps: { net: 0, unhook: 0, measure: 0, hold: 0, log: 0 } }; }

  startJob(job) {
    this.clearJob();
    this.unhooks = unhookSequence(job.id); this.unhookAt = 0; this.unhookHits = 0;
    this.names = logChoices(job.id, job.fish, FISH.map((f) => f.id));
    this.netFish = fishModel(job.fish); this.netFish.scale.setScalar(job.king ? 1.2 : 0.9);
    this.net.add(this.netFish); this.netFish.position.set(0, 0.2, 0);
    this.net.visible = true;
    this.dropArcT = 0.36;
    fx.burst(this.scene, new THREE.Vector3(-0.8, DECK_Y + 1.2, -3.2), {
      n: 8, colors: ['#bfe6ff', '#ffffff', '#ffe27a'], speed: 1.8, up: 2.4, life: 0.55, size: 0.55,
    });
  }

  clearJob() {
    if (this.netFish) { this.net.remove(this.netFish); this.netFish = null; }
    this.clearGroup(this.fishSlot);
    this.net.visible = false; this.ruler.visible = false;
  }

  onStepEnter(id) { if (id === 'measure') this.ruler.visible = true; }

  onSkipStep(id) {
    if (id === 'net') {
      if (this.netFish) {
        this.net.remove(this.netFish);
        this.fishSlot.add(this.netFish);
        this.netFish.position.set(0, 0, 0);
        this.netFish.rotation.set(0, Math.PI / 2, 0);
        this.netFish = null;
      }
      this.net.visible = false;
    } else if (id === 'unhook') {
      this.unhookAt = 3;
      this.unhookHits = 3;
    } else if (id === 'measure') {
      this.ruler.visible = false;
    } else if (id === 'hold') {
      const hold = holdFor(this.job?.fish);
      this.result.hold = hold;
      const target = this.holds[hold];
      const f = this.fishSlot.children[0];
      if (f && target) {
        this.fishSlot.remove(f);
        target.add(f);
        f.position.set(0, 0.62, 0);
        f.scale.multiplyScalar(0.8);
      }
    } else if (id === 'log') {
      this.result.name = this.job?.fish || this.result.name;
    }
  }

  points(steps) { return deckPoints(steps); }

  handleKey(id, key) {
    if (id === 'net' && key === 'go') this.scoop();
    else if (id === 'unhook' && ['left', 'right', 'up', 'down'].includes(key)) this.unhook(key);
    else if (id === 'measure' && key === 'go') this.measure();
    else if (id === 'hold' && /^n[1-2]$/.test(key)) this.chooseHold(DECK_HOLD_INFO[Number(key.slice(1)) - 1].id);
    else if (id === 'log' && /^n[1-3]$/.test(key)) this.chooseName(this.names[Number(key.slice(1)) - 1]);
  }

  scoop() {
    const sc = scoreZone(pingPong(this.stepT, NET_SPEED), NET_ZONE);
    if (this.netFish) { this.net.remove(this.netFish); this.fishSlot.add(this.netFish); this.netFish.position.set(0, 0, 0); this.netFish.rotation.set(0, Math.PI / 2, 0); this.netFish = null; }
    this.net.visible = false;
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
      f.rotation.y = Math.PI / 2 + (this.unhookAt % 2 ? 0.22 : -0.22);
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
    const f = this.fishSlot.children[0];
    if (f && target) {
      this.fishSlot.remove(f);
      target.add(f);
      f.position.set(0, 0.62, 0);
      f.scale.multiplyScalar(0.8);
      squashPulse(target, 0.1);
      fx.burst(this.scene, target.position.clone().add(new THREE.Vector3(0, 0.55, 0)), {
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

  clearHolds() { for (const g of Object.values(this.holds)) while (g.children.length > 2) g.remove(g.children[g.children.length - 1]); }

  jobLine(job) {
    return [h('img', { class: 'bento-tile', src: fishIco(job.fish), alt: '' }), h('em', { class: 'bento-stat-bar bento-row-card' }, `${job.king ? '👑鱼王 · ' : ''}刚钓上的鱼 · ${job.len} cm`)];
  }

  meterFor(id) {
    if (id === 'net') return { zone: NET_ZONE, speed: NET_SPEED };
    if (id === 'measure') return { zone: MEASURE_ZONE, speed: MEASURE_SPEED };
    return null;
  }

  actionsFor(id) {
    if (id === 'net') return [this.btn('🥅 抄 (空格)', 'go', { class: 'bento-tile' })];
    if (id === 'unhook') return [
      h('span', { class: 'fpk-folds bento-stat-bar bento-row-card' }, ...this.unhooks.map((d, i) => h('b', { class: (i < this.unhookAt ? 'done ' : i === this.unhookAt ? 'on ' : '') + 'bento-tile' }, ARROW[d]))),
      this.btn('←', 'left', { class: 'bento-tile' }), this.btn('↑', 'up', { class: 'bento-tile' }), this.btn('↓', 'down', { class: 'bento-tile' }), this.btn('→', 'right', { class: 'bento-tile' }),
    ];
    if (id === 'measure') return [this.btn('📏 量 (空格)', 'go', { class: 'bento-tile' })];
    if (id === 'hold') return DECK_HOLD_INFO.map((hd, i) => this.btn(`${i + 1} ${hd.icon}${hd.name}`, 'n' + (i + 1), { class: 'bento-tile' }));
    if (id === 'log') return this.names.map((fid, i) => this.btn(`${i + 1} ${fishName(fid)}`, 'n' + (i + 1), { class: 'bento-tile' }));
    return [];
  }

  tickStep(id) {
    if (id === 'net' && this.net.visible) this.net.position.x = -1.2 + pingPong(this.stepT, NET_SPEED) * 2.4;
    else if (id === 'measure') this.ruler.position.x = -1 + pingPong(this.stepT, MEASURE_SPEED) * 2;
    else if (id === 'unhook' && this.stepT > UNHOOK_TIME && this.unhookAt < 3) this.unhook('timeout');
    if (this.netFish) {
      this.netFish.rotation.z = Math.sin(this.elapsed * 9) * 0.4;
      if (this.dropArcT > 0) {
        this.dropArcT = Math.max(0, this.dropArcT - 0.016);
        const k = this.dropArcT / 0.36;
        this.netFish.position.y = 0.2 + Math.sin(k * Math.PI) * 0.95;
        this.netFish.position.z = -k * 1.4;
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
