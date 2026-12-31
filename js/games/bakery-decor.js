// 麦香面包房 · 两台设备联机的 P2 裱花台（3D）。通用的房间同步、面板、计时与结算在 pack-station.js。
// P2 在自己设备上只看到房主（P1）刚出炉的面包，不看炉子；每份按五步处理：
// 抹糖霜 → 挤花线 → 割刀口 → 装袋 → 封口贴，完成后交给房主，房主按品质给这份面包上糖霜倍率。
import { THREE, cbox, cyl, group, sph, torus, mergeStatic } from '../core/kit.js';
import { app } from '../core/app.js';
import { roomLights } from './common.js';
import { audio } from '../core/audio.js';
import { bread } from '../live/props.js';
import { BakeryDecorHud } from './bakery-decor-hud.js';
import { PackStationGame } from './pack-station.js';
import {
  DECOR_STEP_INFO, DECOR_FLAVORS, DECOR_BAGS, PIPE_TIME, CUT_SPEED, CUT_ZONE, SEAL_SPEED, SEAL_ZONE,
  scoreGlaze, pipeSequence, scorePipe, scoreBag, scoreZone, pingPong, decorPoints,
} from '../shared/bakery-decor.js';

const BENCH_Y = 0.95;
const CENTER_Z = -0.66;
const TOOL_SWING = 1.7;
const HALF_TURN = Math.PI / 2;

// 桌布只用一张可随场景释放的小纹理，折边、缝线和格纹都画进同一面。
function gingham() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff6e2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(228, 110, 97, .16)';
  for (let i = 0; i < canvas.width; i += 48) {
    ctx.fillRect(i, 0, 24, canvas.height);
    ctx.fillRect(0, i, canvas.width, 24);
  }
  for (const z of [208, 568]) {
    ctx.fillStyle = '#f0a490';
    ctx.fillRect(0, z - 6, canvas.width, 12);
    ctx.fillStyle = '#fff3c8';
    for (let i = 0; i < canvas.width; i += 14) ctx.fillRect(i, z - 1, 8, 2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.offset.set(0.5, 0.5);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(20, 15), new THREE.MeshLambertMaterial({ map }));
  cloth.rotation.x = -HALF_TURN;
  cloth.position.set(0, BENCH_Y, CENTER_Z);
  cloth.receiveShadow = true;
  return cloth;
}

function turntable() {
  const board = group(0, BENCH_Y, CENTER_Z);
  board.add(
    cyl(1.18, 1.14, 0.12, '#b86938', 0, 0, 0, { seg: 52 }),
    cyl(1.17, 1.18, 0.06, '#f4bd78', 0, 0.12, 0, { seg: 52 }),
    cyl(1.07, 1, 0.06, '#fff5da', 0, 0.18, 0, { seg: 52 }),
    torus(1.01, 0.012, '#d29241', 0, 0.245, 0, { rx: HALF_TURN }),
    torus(0.91, 0.01, '#f2aa92', 0, 0.245, 0, { rx: HALF_TURN }),
  );
  for (let i = 0; i < 36; i++) {
    const a = Math.PI * i / 18;
    board.add(sph(0.023, '#fffaf2', Math.cos(a) * 1.06, 0.232, Math.sin(a) * 1.06, { seg: 6, cast: false }));
  }
  mergeStatic(board, [], { bakeColors: true });
  return board;
}

function frostingPot(x, z, flavor) {
  const pot = group(x, BENCH_Y, z);
  pot.add(
    cyl(0.27, 0.2, 0.23, '#fff8e5'),
    torus(0.254, 0.026, flavor.color, 0, 0.225, 0, { rx: HALF_TURN }),
    cyl(0.225, 0.214, 0.03, flavor.color, 0, 0.205),
    torus(0.13, 0.027, flavor.color, 0, 0.233, 0, { rx: HALF_TURN }),
    sph(0.09, flavor.color, 0, 0.243),
  );
  const fruit = flavor.id === 'lemon' ? '#ffc737' : flavor.id === 'berry' ? '#f84351' : '#419751';
  pot.add(sph(0.07, fruit, -0.045, 0.314, 0.02), sph(0.045, '#4da75d', 0.023, 0.329, -0.02));
  mergeStatic(pot, [], { bakeColors: true });
  return pot;
}

function pastryWrap(id, height) {
  const pack = group();
  if (id === 'kraft') {
    pack.add(
      cbox(1.32, height, 0.89, '#dfa262', 0, height / 2, 0, { r: 0.13 }),
      cbox(1.27, 0.07, 0.42, '#f6c487', 0, height + 0.006, -0.19, { r: 0.035 }),
      cbox(1.24, 0.03, 0.04, '#bd763e', 0, height + 0.032, 0.01, { r: 0.014 }),
      cbox(0.12, height, 0.907, '#fff1bf', 0, height / 2, 0, { r: 0.035 }),
      cbox(0.12, 0.05, 0.87, '#fff1bf', 0, height + 0.051, 0, { r: 0.024 }),
    );
    mergeStatic(pack, [], { bakeColors: true });
    return pack;
  }

  pack.add(
    cbox(1.28, height, 0.96, '#f48fa4', 0, height / 2, 0, { r: 0.07 }),
    cbox(1.36, 0.15, 1, '#ffbdc6', 0, height, 0, { r: 0.04 }),
    cbox(0.16, height, 0.98, '#c53351', 0, height / 2, 0, { r: 0.025 }),
    cbox(0.16, 0.165, 1.02, '#c53351', 0, height, 0, { r: 0.03 }),
    cbox(1.3, 0.029, 0.09, '#db5769', 0, height + 0.075, 0, { r: 0.014 }),
  );
  for (const s of [-1, 1]) {
    const bow = torus(0.118, 0.036, '#c53351', 0.18 * s, height + 0.145, -0.25, { rx: HALF_TURN, rz: -s * 0.48 });
    bow.scale.set(1.42, 0.66, 1);
    pack.add(bow);
  }
  pack.add(sph(0.078, '#ffdd69', 0, height + 0.143, -0.18));
  mergeStatic(pack, [], { bakeColors: true });
  return pack;
}

function pastryKnife() {
  return group(0, 0, 0,
    cbox(0.09, 0.075, 0.88, '#7f939e', 0, 0, 0, { r: 0.032 }),
    cbox(0.074, 0.043, 0.85, '#f0ffff', -0.015, 0.043, 0, { r: 0.018 }),
    cbox(0.16, 0.18, 0.46, '#743040', 0, 0.052, 0.56, { r: 0.072 }),
    cbox(0.17, 0.18, 0.078, '#febe61', 0, 0.052, 0.36, { r: 0.035 }),
    sph(0.031, '#ffdf98', 0, 0.139, 0.62));
}

function waxStamp() {
  return group(0, 0, 0,
    cyl(0.15, 0.16, 0.07, '#edaa38'),
    cyl(0.057, 0.09, 0.14, '#8b3c2e', 0, 0.07),
    sph(0.112, '#b9424b', 0, 0.21),
    sph(0.026, '#ffdbb8', -0.055, 0.285, 0.054));
}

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
    roomLights(sc, { ground: 0xffe1cf, hemi: 1.18, sun: 2.1 });
    sc.background = new THREE.Color('#ffe9cf');
    sc.add(gingham());
    const hitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const addHit = (g, w, height, depth, y = 0.25) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, height, depth), hitMat);
      m.position.y = y;
      g.add(m);
      sc.add(g);
    };

    this.glazeProps = DECOR_FLAVORS.map((f, i) => {
      const pot = frostingPot(-2.02 + (i === 1 ? -0.255 : 0), -1.63 + i * 0.64, f);
      addHit(pot, 0.69, 0.48, 0.635);
      return this.tagStationPick(pot, 'glaze', i, { icon: f.icon, id: f.id });
    });
    this.bagProps = DECOR_BAGS.map((b, i) => {
      const carton = pastryWrap(b.id, 0.42);
      carton.scale.setScalar(0.54);
      carton.position.set(1.59 + i * 0.81, BENCH_Y, -1.96 + i * 0.04);
      carton.rotation.y = 0.11 - i * 0.25;
      addHit(carton, 1.41, 0.67, 1.14);
      return this.tagStationPick(carton, 'bag', i, { icon: b.icon, id: b.id });
    });
    const bag = group(1.73, BENCH_Y + 0.205, -0.77,
      cyl(0.225, 0.065, 0.68, '#fffbf0', 0, -0.34),
      cyl(0.103, 0.16, 0.1, '#ed7395', 0, 0.325),
      cyl(0.173, 0.101, 0.16, '#fff0ce', 0, 0.417),
      cyl(0.068, 0.023, 0.14, '#90969f', 0, -0.48));
    bag.rotation.set(-1.3, 0, 0.43, 'ZXY');
    addHit(bag, 0.49, 1.04, 0.49, 0);
    this.pipingBag = this.tagStationPick(bag, 'pipe', 0, { icon: '🧁' });
    this.knife = this.tagStationPick(pastryKnife(), 'cut', 0, { icon: '🔪' });
    addHit(this.knife, 0.4, 0.24, 1.2, 0.09);
    this.sealProp = this.tagStationPick(waxStamp(), 'seal', 0, { icon: '🏷️' });
    addHit(this.sealProp, 0.49, 0.45, 0.49, 0.16);
    this.restTools();

    this.board = turntable();
    addHit(this.board, 2.13, 0.72, 1.86, 0.41);
    this.targetPickObj = this.tagStationPick(this.board, 'target', 0, { icon: '🍞' });
    this.loaf = group(0, 0.245, 0);
    this.decor = group(0, 0.245, 0);
    this.wrapG = group(0, 0.245, 0);
    this.board.add(this.loaf, this.decor, this.wrapG);
    this.camera.position.set(0, 7.1, 4);
    this.camera.lookAt(0, 1.19, CENTER_Z);
  }

  restTools() {
    this.knife.position.set(2.28, BENCH_Y + 0.084, -0.765);
    this.knife.rotation.y = -0.23;
    this.sealProp.position.set(1.56, BENCH_Y, 0.11);
  }

  // ——— 一份面包的开始与清理 ———
  newResult(job) { return { id: job.id, flavor: job.want || 'berry', bag: 'kraft', steps: { glaze: 0, pipe: 0, cut: 0, bag: 0, seal: 0 } }; }
  startJob(job) {
    this.clearJob();
    const m = bread(job.bread);
    m.scale.setScalar(({ baguette: 1.76, toast: 1.65, roll: 1.84 })[job.bread] || 2.03);
    this.loaf.add(m);
    m.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
    this.top = size.y;
    this.glazeWidth = Math.min(1.32, size.x * 0.89);
    this.glazeDepth = Math.min(0.8, size.z * 0.84);
    this.pipes = pipeSequence(job.id);
    this.pipeAt = 0;
    this.pipeHits = 0;
  }

  clearJob() {
    this.clearGroup(this.loaf);
    this.clearGroup(this.decor);
    this.clearGroup(this.wrapG);
    this.loaf.visible = this.decor.visible = true;
    this.restTools();
  }

  onStepEnter(id) {
    this.restTools();
    const meter = this.meterFor(id);
    if (meter) this.setMeterPosition(0, meter);
    if (!id) this.renderPanel();
  }

  onSkipStep(id) {
    if (id === 'glaze') this.spread(this.job?.want || 'berry');
    if (id === 'pipe') {
      for (let i = 0; i < this.pipes.length; i++) this.rosette(i);
      this.pipeAt = this.pipeHits = this.pipes.length;
    }
    if (id === 'cut') this.sliceBread();
    if (id === 'bag') this.wrapBread(this.job?.vip ? 'gift' : 'kraft');
    if (id === 'seal') this.stickSeal(true);
  }

  spread(id) {
    this.result.flavor = id;
    const color = DECOR_FLAVORS.find(f => f.id === id).color;
    const w = this.glazeWidth, d = this.glazeDepth;
    this.decor.add(cbox(w, 0.125, d, color, 0, this.top - 0.036, 0, { r: 0.062 }));
    for (let i = -2; i <= 2; i++) {
      const drop = sph(0.071, color, i * w * 0.184, this.top - 0.071, d * 0.435);
      drop.scale.set(1.35, i % 2 ? 1.08 : 1.8, 0.86);
      this.decor.add(drop);
    }
  }

  rosette(i) {
    const color = DECOR_FLAVORS.find(f => f.id === this.result.flavor).color;
    const swirl = group((i - 1.5) * this.glazeWidth * 0.238, this.top + 0.053, -this.glazeDepth * 0.17);
    for (let p = 0; p < 5; p++) {
      const a = Math.PI * p * 0.4;
      swirl.add(sph(0.056, '#fffbea', 0.044 * Math.cos(a), 0, 0.044 * Math.sin(a), { seg: 9 }));
    }
    swirl.add(sph(0.043, color, 0, 0.056, 0));
    mergeStatic(swirl, [], { bakeColors: true });
    this.decor.add(swirl);
  }

  sliceBread() {
    for (const i of [-1, 0, 1]) {
      this.decor.add(cbox(0.033, 0.031, this.glazeDepth * 0.34, '#884326',
        this.glazeWidth * 0.27 * i, this.top + 0.027, this.glazeDepth * 0.22, { r: 0.012, ry: 0.5 }));
    }
  }

  wrapBread(id) {
    this.result.bag = id;
    this.loaf.visible = this.decor.visible = false;
    this.wrapH = id === 'gift' ? 0.545 : 0.63;
    this.wrapG.add(pastryWrap(id, this.wrapH));
  }

  stickSeal(perfect) {
    this.wrapG.add(cyl(0.125, 0.125, 0.038, perfect ? '#f5b43c' : '#f0c9d6',
      0, this.wrapH + 0.096, 0, { seg: 18 }));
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
    this.spread(id);
    audio.sfx('perfect');
    this.finishStep(scoreGlaze(id, this.job.want));
  }
  pipe(dir) {
    const ok = dir === this.pipes[this.pipeAt] && this.stepT <= PIPE_TIME;
    if (ok) {
      this.pipeHits++;
      audio.sfx('pop', 3);
      this.rosette(this.pipeAt);
    } else audio.sfx('error');
    this.pipeAt++; this.stepT = 0;
    if (this.pipeAt >= this.pipes.length) this.finishStep(scorePipe(this.pipeHits));
    else this.renderPanel();
  }
  cut() {
    const sc = scoreZone(pingPong(this.stepT, CUT_SPEED), CUT_ZONE);
    this.sliceBread();
    audio.sfx(sc >= 1 ? 'harvest' : 'remove');
    this.finishStep(sc);
  }
  chooseBag(id) {
    this.wrapBread(id);
    audio.sfx('tab');
    this.finishStep(scoreBag(id, this.job.vip));
  }
  seal() {
    const sc = scoreZone(pingPong(this.stepT, SEAL_SPEED), SEAL_ZONE);
    this.stickSeal(sc >= 1);
    audio.sfx(sc >= 1 ? 'harvest' : 'pop');
    this.finishStep(sc);
  }

  // 步骤反馈让开刀口和印章；保持拖动目标在转台正中。
  floatAt(position, text, style) {
    const feedback = position.clone();
    feedback.x -= 0.98;
    feedback.z -= 0.42;
    super.floatAt(feedback, text, style);
  }

  // 刀和印章就是游标。两条定位线按同一投影计算，和规则共用落点区间。
  createStationPanel() {
    this.aimPoint = new THREE.Vector3();
    this.pastry = new BakeryDecorHud(this);
    this.actionsEl = this.pastry.actions;
    return [this.pastry.panel];
  }

  renderPanel() { this.pastry?.render(); }

  meterFor(id) {
    if (id === 'cut') return { zone: CUT_ZONE, speed: CUT_SPEED };
    if (id === 'seal') return { zone: SEAL_ZONE, speed: SEAL_SPEED };
    return null;
  }

  setMeterPosition(position, { zone }) {
    const cutting = this.stepInfo[this.step]?.id === 'cut';
    const tool = cutting ? this.knife : this.sealProp;
    const height = BENCH_Y + 0.245 + (cutting ? this.top + 0.19 : this.wrapH + 0.13);
    tool.rotation.y = 0;
    tool.position.set((position - 0.5) * TOOL_SWING, height, CENTER_Z);
    const project = edge => app.project(this.aimPoint.set((edge - 0.5) * TOOL_SWING, height, CENTER_Z), this.camera);
    const left = project(zone[0]), right = project(zone[1]);
    this.pastry.showAim(left, right, position >= zone[0] && position <= zone[1]);
  }

  tickStep(id) {
    this.pastry.placeProps();
    if (id !== 'pipe') return;
    this.pastry.showDeadline(this.stepT);
    if (this.stepT > PIPE_TIME && this.pipeAt < this.pipes.length) this.pipe('timeout');
  }
}
