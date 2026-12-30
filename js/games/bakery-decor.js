// 麦香面包房 · 两台设备联机的 P2 裱花台（3D）。通用的房间同步、面板、计时与结算在 pack-station.js。
// P2 在自己设备上只看到房主（P1）刚出炉的面包，不看炉子；每份按五步处理：
// 抹糖霜 → 挤花线 → 割刀口 → 装袋 → 封口贴，完成后交给房主，房主按品质给这份面包上糖霜倍率。
import { THREE, cbox, box, cyl, group, sph } from '../core/kit.js';
import { buildRoom, roomLights, wallWindow, shelf } from './common.js';
import { audio } from '../core/audio.js';
import { h } from '../core/util.js';
import { bread, breadIco } from '../live/props.js';
import { BREADS } from '../live/data.js';
import { PackStationGame } from './pack-station.js';
import {
  DECOR_STEP_INFO, DECOR_FLAVORS, DECOR_BAGS, PIPE_TIME, CUT_SPEED, CUT_ZONE, SEAL_SPEED, SEAL_ZONE,
  scoreGlaze, pipeSequence, scorePipe, scoreBag, scoreZone, pingPong, decorPoints,
} from '../shared/bakery-decor.js';

const PIPE_ICON = { left: '←', right: '→', up: '↑', down: '↓' };
const BENCH_Y = 0.95;

// ——— 老爹烘焙店 (Papa's Bakeria) 四季节日限定糖霜 ———
const HOLIDAY_FROSTING_LIST = Object.freeze([
  Object.freeze({ id: 'spring_sakura', name: '🌸樱花蜜粉霜', season: 'spring', bonusMult: 1.25 }),
  Object.freeze({ id: 'summer_lemon', name: '🍋盛夏柠香釉', season: 'summer', bonusMult: 1.25 }),
  Object.freeze({ id: 'autumn_maple', name: '🍁枫糖肉桂霜', season: 'autumn', bonusMult: 1.25 }),
  Object.freeze({ id: 'winter_snow', name: '❄️初雪香草糖', season: 'winter', bonusMult: 1.25 }),
]);
const HOLIDAY_FROSTINGS = {
  spring_sakura: HOLIDAY_FROSTING_LIST[0],
  summer_lemon: HOLIDAY_FROSTING_LIST[1],
  autumn_maple: HOLIDAY_FROSTING_LIST[2],
  winter_snow: HOLIDAY_FROSTING_LIST[3],
};
Object.defineProperties(HOLIDAY_FROSTINGS, {
  length: { value: HOLIDAY_FROSTING_LIST.length, enumerable: false },
  0: { value: HOLIDAY_FROSTING_LIST[0], enumerable: false },
  1: { value: HOLIDAY_FROSTING_LIST[1], enumerable: false },
  2: { value: HOLIDAY_FROSTING_LIST[2], enumerable: false },
  3: { value: HOLIDAY_FROSTING_LIST[3], enumerable: false },
  find: { value: (fn) => HOLIDAY_FROSTING_LIST.find(fn), enumerable: false },
  map: { value: (fn) => HOLIDAY_FROSTING_LIST.map(fn), enumerable: false },
  filter: { value: (fn) => HOLIDAY_FROSTING_LIST.filter(fn), enumerable: false },
  forEach: { value: (fn) => HOLIDAY_FROSTING_LIST.forEach(fn), enumerable: false },
  some: { value: (fn) => HOLIDAY_FROSTING_LIST.some(fn), enumerable: false },
  every: { value: (fn) => HOLIDAY_FROSTING_LIST.every(fn), enumerable: false },
  [Symbol.iterator]: { value: () => HOLIDAY_FROSTING_LIST[Symbol.iterator](), enumerable: false },
});
Object.freeze(HOLIDAY_FROSTINGS);

function applyHolidayFrosting(item, frostingId = 'spring_sakura', activeSeason = 'spring') {
  const key = typeof frostingId === 'object' && frostingId ? frostingId.id : frostingId;
  const frosting = HOLIDAY_FROSTINGS[key]
    || HOLIDAY_FROSTING_LIST.find((f) => f.id === key || f.season === key)
    || HOLIDAY_FROSTINGS.spring_sakura;
  const seasonStr = String(activeSeason || '').toLowerCase();
  const matchedSeason = Boolean(seasonStr && frosting.season === seasonStr);
  const bonusMult = matchedSeason ? frosting.bonusMult : 1.1;
  const label = matchedSeason
    ? `${frosting.name} · 当季限定×${bonusMult}`
    : `${frosting.name} · 常规×${bonusMult}`;
  if (item && typeof item === 'object') {
    item.holidayFrosting = frosting.id;
    item.holidayFrostingName = frosting.name;
    item.frostingId = frosting.id;
    item.glazed = true;
    item.glazeMul = Math.max(item.glazeMul || 1, bonusMult);
    item.bonusMult = bonusMult;
    item.matchedSeason = matchedSeason;
    if (typeof item.value === 'number') {
      item.holidayValue = Math.round(item.value * bonusMult);
    }
  }
  return {
    id: frosting.id,
    frostingId: frosting.id,
    name: frosting.name,
    season: frosting.season,
    matchedSeason,
    bonusMult,
    label,
  };
}

export class BakeryDecorGame extends PackStationGame {
  static HOLIDAY_FROSTINGS = HOLIDAY_FROSTINGS;
  static holidayFrostings = HOLIDAY_FROSTINGS;
  static applyHolidayFrosting = applyHolidayFrosting;
  applyHolidayFrosting(item, frostingId, activeSeason) {
    return applyHolidayFrosting(item, frostingId, activeSeason);
  }
  constructor(game, room) {
    super(game, room, {
      shopId: 'bakery', stepInfo: DECOR_STEP_INFO, title: '🧁 P2 裱花台', roomTitle: '联机裱花', unit: '面包',
      waitText: '等房主送来出炉面包…', emptyText: '传送筐空着 · 房主出炉后自动送到这里',
      ability: '💧水雾降温·共用', abilityCd: '💧水雾', abilityToast: '💧 水雾已发给房主：过热的炉子降回火候带',
      statKey: 'bakery_decor', focus: new THREE.Vector3(0, BENCH_Y + 0.5, -0.7),
    });
  }

  build() {
    const sc = this.scene;
    buildRoom(sc, { w: 18, d: 12, z0: -6.5, floorA: '#f6e3c8', floorB: '#fff4e0', wall: '#ffe9cf', trim: '#f6a56b', bg: '#ffe9cf' });
    roomLights(sc, { ground: 0xffe6c9 });
    const win = wallWindow(2.6, 2.2, '#f6a56b'); win.position.set(-4.2, 3.4, -6.45); sc.add(win);
    const sh = shelf(3.4, BREADS.slice(0, 3).map((b) => { const m = bread(b.id); m.scale.setScalar(0.8); return m; }));
    sh.position.set(3.4, 2.4, -6.2); sc.add(sh);
    // 后景窑炉传递口与出炉木托盘：让 P2 能看到房主刚出炉递过来的热面包
    this.ovenHatch = group(0, 0, -6.05);
    this.ovenHatch.add(
      box(2.8, 2.5, 0.9, '#e0a184', 0, 0, 0, { r: 0.1 }),
      cbox(2.0, 1.35, 0.24, '#5b4252', 0, 1.25, 0.42, { r: 0.35 }),
      cbox(1.6, 1.0, 0.16, '#ffb347', 0, 1.2, 0.48, { r: 0.28 }),
    );
    sc.add(this.ovenHatch);
    // 裱花台：奶油色台面 + 左后角三瓶糖霜 + 左前包装袋/礼盒 + 右后角裱花袋 + 右前割包刀/封口贴 + 中央木砧板
    sc.add(box(7.2, BENCH_Y, 2.6, '#e8b98d', 0, 0, -0.6, { r: 0.08 }));
    sc.add(box(7.4, 0.1, 2.8, '#fff4e0', 0, BENCH_Y, -0.6, { r: 0.04 }));
    const hitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const addHit = (g, w, hgt, d, y = 0.25) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), hitMat);
      m.position.y = y;
      g.add(m);
    };
    this.glazeProps = DECOR_FLAVORS.map((f, i) => {
      const g = group(-2.85 + i * 0.56, BENCH_Y + 0.1, -1.45);
      g.add(cyl(0.16, 0.18, 0.42, f.color, 0, 0, 0, { seg: 14 }), cyl(0.07, 0.07, 0.12, '#ffffff', 0, 0.42, 0, { seg: 10 }));
      addHit(g, 0.52, 0.72, 0.52, 0.28);
      sc.add(g);
      return this.tagStationPick(g, 'glaze', i, { icon: f.icon, id: f.id });
    });
    this.bagProps = DECOR_BAGS.map((b, i) => {
      const g = group(-2.5 + i * 0.75, BENCH_Y + 0.1, -0.68);
      g.add(cbox(0.46, 0.32, 0.36, b.color, 0, 0.16, 0, { r: 0.04 }));
      addHit(g, 0.62, 0.58, 0.54, 0.22);
      sc.add(g);
      return this.tagStationPick(g, 'bag', i, { icon: b.icon, id: b.id });
    });
    const pipingBag = group(2.35, BENCH_Y + 0.12, -1.45);
    pipingBag.add(cyl(0.02, 0.2, 0.55, '#fffaf3', 0, 0, 0, { seg: 12 }));
    pipingBag.rotation.z = Math.PI / 2.4;
    addHit(pipingBag, 0.68, 0.68, 0.58, 0.2);
    sc.add(pipingBag);
    this.pipingBag = this.tagStationPick(pipingBag, 'pipe', 0, { icon: '🧁' });
    this.knife = group(1.55, BENCH_Y + 0.12, -0.7);
    this.knife.add(cbox(0.08, 0.02, 0.6, '#d9e2ec', 0, 0, 0, { r: 0.01 }), cbox(0.1, 0.06, 0.22, '#8a6a55', 0, 0, 0.38, { r: 0.02 }));
    addHit(this.knife, 0.56, 0.56, 0.78, 0.16);
    sc.add(this.knife);
    this.tagStationPick(this.knife, 'cut', 0, { icon: '🔪' });
    this.sealProp = group(2.45, BENCH_Y + 0.1, -0.68);
    this.sealProp.add(cyl(0.22, 0.22, 0.12, '#ffd24f', 0, 0.06, 0, { seg: 14 }), cyl(0.14, 0.14, 0.14, '#fffdf7', 0, 0.07, 0, { seg: 12 }));
    addHit(this.sealProp, 0.58, 0.55, 0.54, 0.2);
    sc.add(this.sealProp);
    this.tagStationPick(this.sealProp, 'seal', 0, { icon: '🏷️' });
    this.board = group(0, BENCH_Y + 0.1, -0.7);
    this.board.add(cbox(1.6, 0.08, 1.0, '#d9a877', 0, 0, 0, { r: 0.04 }));
    addHit(this.board, 1.75, 0.9, 1.15, 0.36);
    sc.add(this.board);
    this.targetPickObj = this.tagStationPick(this.board, 'target', 0, { icon: '🍞' });
    this.loaf = group(0, 0.06, 0); this.board.add(this.loaf);
    this.decor = group(0, 0.06, 0); this.board.add(this.decor);
    this.wrapG = group(0, 0.04, 0); this.board.add(this.wrapG);
    this.camera.position.set(0, 6.4, 4.6);
    this.camera.lookAt(0, BENCH_Y + 0.3, -0.35);
  }

  // ——— 一份面包的开始与清理 ———
  newResult(job) { return { id: job.id, flavor: job.want || 'berry', bag: 'kraft', steps: { glaze: 0, pipe: 0, cut: 0, bag: 0, seal: 0 } }; }
  startJob(job) {
    this.clearJob();
    const m = bread(job.bread); m.scale.setScalar(1.1); this.loaf.add(m);
    // 糖霜、花线、刀口和袋子都按这只面包的实际高度摆放（吐司高、可颂矮）
    this.loaf.updateMatrixWorld(true);
    const top = new THREE.Box3().setFromObject(m).max.y;
    const base = new THREE.Vector3(); this.loaf.getWorldPosition(base);
    this.top = Math.max(0.2, top - base.y);
    this.pipes = pipeSequence(job.id); this.pipeAt = 0; this.pipeHits = 0;
    if (this.ovenHatch) this.ovenHatch.scale.set(1.06, 0.95, 1.06);
  }
  clearJob() {
    this.clearGroup(this.loaf); this.clearGroup(this.decor); this.clearGroup(this.wrapG);
    this.knife.position.set(1.55, BENCH_Y + 0.12, -0.7);
  }
  onStepEnter(id) { if (id === 'cut') this.knife.visible = true; }
  onSkipStep(id) {
    if (id === 'glaze') {
      const idFlav = this.job?.want || 'berry';
      this.result.flavor = idFlav;
      const f = DECOR_FLAVORS.find((x) => x.id === idFlav) || DECOR_FLAVORS[0];
      this.decor.add(cbox(0.7, 0.05, 0.36, f.color, 0, (this.top || 0.3) + 0.01, 0, { r: 0.05 }));
    } else if (id === 'pipe') {
      const f = DECOR_FLAVORS.find((x) => x.id === this.result.flavor);
      for (let p = 0; p < 4; p++) {
        for (let k = 0; k < 3; k++) this.decor.add(sph(0.045, '#ffffff', -0.28 + p * 0.18 + k * 0.05, (this.top || 0.3) + 0.06, (k % 2 ? 0.05 : -0.05), { opacity: 0.95 }));
        if (f) this.decor.add(sph(0.03, f.color, -0.28 + p * 0.18, (this.top || 0.3) + 0.1, 0));
      }
      this.pipeAt = 4;
      this.pipeHits = 4;
    } else if (id === 'cut') {
      for (let k = 0; k < 3; k++) this.decor.add(cbox(0.03, 0.02, 0.22, '#7a4a2a', -0.2 + k * 0.2, (this.top || 0.3) + 0.05, 0.12, { r: 0.01, ry: 0.5 }));
      this.knife.position.set(1.55, BENCH_Y + 0.12, -0.7);
    } else if (id === 'bag') {
      const bagId = this.job?.vip ? 'gift' : 'kraft';
      this.result.bag = bagId;
      const b = DECOR_BAGS.find((x) => x.id === bagId) || DECOR_BAGS[0];
      const hgt = (this.top || 0.3) + 0.18;
      this.wrapH = hgt;
      this.wrapG.add(bagId === 'gift'
        ? cbox(1.15, hgt, 0.8, b.color, 0, hgt / 2, 0, { r: 0.06, opacity: 0.8 })
        : cbox(1.05, hgt + 0.15, 0.7, b.color, 0, (hgt + 0.15) / 2, 0, { r: 0.03, opacity: 0.8 }));
    } else if (id === 'seal') {
      this.wrapG.add(cyl(0.12, 0.12, 0.02, '#ffd24f', 0, (this.wrapH || 0.6) + (this.result.bag === 'gift' ? 0 : 0.15) + 0.01, 0, { seg: 14 }));
    }
  }
  points(steps) { return decorPoints(steps); }

  // ——— 操作 ———
  handleKey(id, key) {
    if (id === 'glaze' && /^n[1-3]$/.test(key)) this.chooseFlavor(DECOR_FLAVORS[Number(key.slice(1)) - 1].id);
    else if (id === 'pipe' && ['left', 'right', 'up', 'down'].includes(key)) this.pipe(key);
    else if (id === 'cut' && key === 'go') this.cut();
    else if (id === 'bag' && /^n[1-2]$/.test(key)) this.chooseBag(DECOR_BAGS[Number(key.slice(1)) - 1].id);
    else if (id === 'seal' && key === 'go') this.seal();
  }
  chooseFlavor(id) {
    this.result.flavor = id;
    const f = DECOR_FLAVORS.find((x) => x.id === id);
    this.decor.add(cbox(0.7, 0.05, 0.36, f.color, 0, this.top + 0.01, 0, { r: 0.05 }));
    audio.sfx('perfect');
    this.finishStep(scoreGlaze(id, this.job.want));
  }
  pipe(dir) {
    const ok = dir === this.pipes[this.pipeAt] && this.stepT <= PIPE_TIME;
    if (ok) {
      this.pipeHits++; audio.sfx('pop', 3);
      const f = DECOR_FLAVORS.find((x) => x.id === this.result.flavor);
      for (let k = 0; k < 3; k++) this.decor.add(sph(0.045, '#ffffff', -0.28 + this.pipeAt * 0.18 + k * 0.05, this.top + 0.06, (k % 2 ? 0.05 : -0.05), { opacity: 0.95 }));
      if (f) this.decor.add(sph(0.03, f.color, -0.28 + this.pipeAt * 0.18, this.top + 0.1, 0));
    } else audio.sfx('error');
    this.pipeAt++; this.stepT = 0;
    if (this.pipeAt >= 4) this.finishStep(scorePipe(this.pipeHits));
    else this.renderPanel();
  }
  cut() {
    const sc = scoreZone(pingPong(this.stepT, CUT_SPEED), CUT_ZONE);
    for (let k = 0; k < 3; k++) this.decor.add(cbox(0.03, 0.02, 0.22, '#7a4a2a', -0.2 + k * 0.2, this.top + 0.05, 0.12, { r: 0.01, ry: 0.5 }));
    audio.sfx(sc >= 1 ? 'harvest' : 'remove');
    this.knife.position.set(1.55, BENCH_Y + 0.12, -0.7);
    this.finishStep(sc);
  }
  chooseBag(id) {
    this.result.bag = id;
    const b = DECOR_BAGS.find((x) => x.id === id);
    const hgt = this.top + 0.18;
    this.wrapH = hgt;
    this.wrapG.add(id === 'gift'
      ? cbox(1.15, hgt, 0.8, b.color, 0, hgt / 2, 0, { r: 0.06, opacity: 0.8 })
      : cbox(1.05, hgt + 0.15, 0.7, b.color, 0, (hgt + 0.15) / 2, 0, { r: 0.03, opacity: 0.8 }));
    audio.sfx('tab');
    this.finishStep(scoreBag(id, this.job.vip));
  }
  seal() {
    const sc = scoreZone(pingPong(this.stepT, SEAL_SPEED), SEAL_ZONE);
    this.wrapG.add(cyl(0.12, 0.12, 0.02, sc >= 1 ? '#ffd24f' : '#f0c9d6', 0, (this.wrapH || 0.6) + (this.result.bag === 'gift' ? 0 : 0.15) + 0.01, 0, { seg: 14 }));
    audio.sfx(sc >= 1 ? 'harvest' : 'pop');
    this.finishStep(sc);
  }

  // ——— 面板 ———
  jobLine(job) {
    const b = BREADS.find((x) => x.id === job.bread);
    const want = DECOR_FLAVORS.find((f) => f.id === job.want);
    return [
      h('img', { class: 'bento-tile', src: breadIco(job.bread), alt: '' }),
      h('em', { class: 'bento-stat-bar bento-row-card' }, `${b?.name || job.bread}${want ? ` · 客人想要${want.icon}${want.name}` : ' · 客人没点口味'}${job.vip ? ' · 熟客' : ''}`),
    ];
  }
  meterFor(id) {
    if (id === 'cut') return { zone: CUT_ZONE, speed: CUT_SPEED };
    if (id === 'seal') return { zone: SEAL_ZONE, speed: SEAL_SPEED };
    return null;
  }
  actionsFor(id) {
    if (id === 'glaze') return DECOR_FLAVORS.map((f, i) => this.btn(`${i + 1} ${f.icon}${f.name}${f.id === this.job.want ? ' ★' : ''}`, 'n' + (i + 1), { class: 'bento-tile' }));
    if (id === 'pipe') return [
      h('span', { class: 'fpk-folds bento-stat-bar bento-row-card' }, ...this.pipes.map((d, i) => h('b', { class: (i < this.pipeAt ? 'done ' : i === this.pipeAt ? 'on ' : '') + 'bento-tile' }, PIPE_ICON[d]))),
      this.btn('←', 'left', { class: 'bento-tile' }), this.btn('↑', 'up', { class: 'bento-tile' }), this.btn('↓', 'down', { class: 'bento-tile' }), this.btn('→', 'right', { class: 'bento-tile' }),
    ];
    if (id === 'cut') return [this.btn('🔪 割 (空格)', 'go', { class: 'bento-tile' })];
    if (id === 'bag') return DECOR_BAGS.map((b, i) => this.btn(`${i + 1} ${b.icon}${b.name}${(b.id === 'gift') === !!this.job.vip ? ' ★' : ''}`, 'n' + (i + 1), { class: 'bento-tile' }));
    if (id === 'seal') return [this.btn('🏷️ 贴 (空格)', 'go', { class: 'bento-tile' })];
    return [];
  }
  tickStep(id) {
    if (id === 'cut') { this.knife.position.x = -0.6 + pingPong(this.stepT, CUT_SPEED) * 1.2; this.knife.position.y = BENCH_Y + 0.16 + (this.top || 0.3) + 0.08; }
    else if (id === 'pipe' && this.stepT > PIPE_TIME && this.pipeAt < 4) this.pipe('timeout');
    this.loaf.rotation.y = Math.sin(this.elapsed * 0.6) * 0.12;
    if (this.ovenHatch) {
      this.ovenHatch.scale.x += (1 - this.ovenHatch.scale.x) * 0.12;
      this.ovenHatch.scale.y += (1 - this.ovenHatch.scale.y) * 0.12;
      this.ovenHatch.scale.z += (1 - this.ovenHatch.scale.z) * 0.12;
    }
  }
}
