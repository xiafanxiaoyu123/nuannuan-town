import { buildMomoCloak } from './momo-cloak-models.js';
import { normalizeMomoCloak } from './momo-cloaks.js';
// 方块人：暖暖、路人与大喵。全部由圆角方块搭成，动作为程序动画。
// 服饰造型参考《无限暖暖》套装立绘做方块化还原（见 data.js 的 SETS）。
import { THREE, mergeStatic, cbox, sph, torus, group, mat, disposeSceneResources } from '../core/kit.js';
import { applyFabric } from './dye-fabric.js';
import { CLOTH, DEFAULT_OUTFIT } from '../data.js';
import { damp, rand, pick } from '../core/util.js';
import { PHOTO_MOTION_PERIODS } from '../live/photo-poses.js';
import { buildHair, buildAcc, buildBack } from './clothing-hair-acc.js';
import { buildTorso, buildArm, buildLeg } from './clothing-parts.js';
import { EmoteBubble } from './character-emotes.js';

const SKIN = '#ffe4d6';
const ns = { cast: false, receive: false };

// 进入姿势时自动冒出的头顶符号：[符号候选, 出现概率, 是否循环]。拍照姿势不冒（照片里保持干净）。
const POSE_EMOTES = {
  cheer: [['sparkle', 'note', 'heart'], 1], wave: [['note'], 1], sad: [['sweat'], 1], sleep: [['zzz'], 1, true],
  shy: [['heart'], 1], think: [['dots'], 1], reel: [['exclaim'], 1], surprise: [['exclaim'], 1], pick: [['sparkle'], 0.35],
};
// 各姿势的脸：眼睛开合/大小、视线、嘴型、腮红
const EXPRESSIONS = {
  neutral: { eyeY: 1, eyeX: 1, gx: 0, gy: 0, mx: 1, my: 1, blush: 1 },
  smile: { eyeY: 1, eyeX: 1, gx: 0, gy: 0, mx: 1.35, my: 1.15, blush: 1.1 },
  joy: { eyeY: 0.35, eyeX: 1.04, gx: 0, gy: 0, mx: 1.15, my: 2.4, blush: 1.2 },
  surprise: { eyeY: 1.22, eyeX: 1.12, gx: 0, gy: 0.006, mx: 0.72, my: 2.7, blush: 1 },
  shy: { eyeY: 0.78, eyeX: 1, gx: -0.016, gy: -0.012, mx: 0.8, my: 1, blush: 1.6 },
  sad: { eyeY: 0.7, eyeX: 0.96, gx: 0, gy: -0.014, mx: 0.68, my: 0.8, blush: 0.85 },
  think: { eyeY: 0.92, eyeX: 1, gx: 0.022, gy: 0.016, mx: 0.66, my: 1, blush: 1 },
  focus: { eyeY: 0.84, eyeX: 1, gx: 0, gy: -0.01, mx: 0.85, my: 1, blush: 1 },
  sleep: { eyeY: 0.1, eyeX: 1.04, gx: 0, gy: -0.006, mx: 0.7, my: 1, blush: 1.05 },
};
const POSE_EXPRESSION = {
  cheer: 'joy', happy: 'joy', photo_happy: 'joy', photo_cheer: 'joy',
  wave: 'smile', twirl: 'smile', photo_twirl: 'smile', photo_greeting: 'smile', photo_heart: 'smile', photo_star: 'smile',
  photo_salute: 'smile', photo_curtsy: 'smile', photo_balance: 'smile', photo_walk: 'smile', sit_eat: 'smile',
  shy: 'shy', photo_shy: 'shy', sad: 'sad', think: 'think', photo_think: 'think', sleep: 'sleep', surprise: 'surprise', reel: 'surprise',
  work: 'focus', water: 'focus', pick: 'focus', fish: 'focus', sit_read: 'focus', carry: 'focus',
};
// 浇水时手里自动拿出的小水壶（材质/几何走 kit 缓存，全体角色共用）。
// 挂点先抵消浇水时手臂前抬的角度，壶身在下、壶嘴朝前下方。
function wateringCan() {
  const g = group();
  g.name = 'character-watering-can';
  g.rotation.x = 1.1 + 0.3; // 再往前倾一点，像正在倒水
  g.scale.setScalar(1.35);
  g.add(cbox(0.035, 0.06, 0.12, '#5fb0d8', 0, -0.03, 0, { r: 0.012, ...ns }));        // 提手
  g.add(cbox(0.17, 0.14, 0.15, '#8fcdea', 0, -0.13, 0, { r: 0.04, ...ns }));          // 壶身
  g.add(cbox(0.175, 0.025, 0.155, '#ffffff', 0, -0.09, 0, { r: 0.01, ...ns }));       // 白色腰线
  const spout = group(0, -0.15, 0.08); spout.rotation.x = 0.55; g.add(spout);
  spout.add(cbox(0.035, 0.035, 0.18, '#8fcdea', 0, 0, 0.09, { r: 0.012, ...ns }));
  spout.add(cbox(0.07, 0.07, 0.03, '#5fb0d8', 0, 0, 0.19, { r: 0.015, ...ns }));     // 莲蓬头
  return g;
}

// 闲站久了偶尔做的小动作（只给场景里的角色，图标/立绘不做）
const FIDGETS = [['look', 2.8], ['stretch', 2.4], ['sway', 3], ['tap', 1.8]];

// ————————————————— 角色 —————————————————
export function outfitToLook(outfit, base = {}) {
  const o = { ...DEFAULT_OUTFIT, ...outfit };
  const get = (k) => CLOTH[o[k]] || CLOTH[DEFAULT_OUTFIT[k]];
  return { skin: SKIN, eye: '#7a3f6b', ...base, hair: get('hair'), dress: get('dress'), shoes: get('shoes'), acc: get('acc'), back: get('back') };
}

// 发丝天使光环：悬在发顶上方一圈。高度按本套发型的实际发顶自动抬起，并留出呼吸/点头摆幅，
// 圆环任何时刻都不与头发相交（相交线会随呼吸在发面上爬动、闪出锯齿）；头饰占住这圈空间时不生成。
const HALO_R = 0.28, HALO_TUBE = 0.014, HALO_TILT = 0.18, HALO_Z = 0.04;
const HALO_HALF_H = HALO_R * Math.sin(HALO_TILT + 0.1) + HALO_TUBE; // 含呼吸 ±0.025 与点头 0.3×0.22 的摆幅
function buildHairHalo(hc, hairG, accNodes) {
  hc.updateWorldMatrix(true, true);
  const toLocal = hc.matrixWorld.clone().invert();
  const boxOf = (nodes) => { const bx = new THREE.Box3(); for (const n of nodes) bx.expandByObject(n); return bx.applyMatrix4(toLocal); };
  const y = boxOf([hairG]).max.y + HALO_HALF_H + 0.02;
  const reach = HALO_R + HALO_TUBE + 0.02;
  const space = new THREE.Box3(new THREE.Vector3(-reach, y - HALO_HALF_H - 0.02, HALO_Z - reach), new THREE.Vector3(reach, y + HALO_HALF_H + 0.02, HALO_Z + reach));
  if (accNodes.length && boxOf(accNodes).intersectsBox(space)) return null;
  const halo = torus(HALO_R, HALO_TUBE, '#fff8eb', 0, y, HALO_Z, { rx: Math.PI / 2 - HALO_TILT, rough: 0.25, metal: 0.15, emissive: '#fff2d6', ei: 0.32, ...ns });
  halo.name = 'character-hair-halo';
  hc.add(halo);
  return halo;
}

// 全体角色共用同一份脚下软接触影材质（标 shared 避免单个角色销毁时误释放）；几何体仍随角色各自释放以兼容渲染销毁探针。
const CONTACT_BLOB_MAT = new THREE.MeshBasicMaterial({ color: 0x6b5360, transparent: true, opacity: 0.18, depthWrite: false });
CONTACT_BLOB_MAT.userData.shared = true;

function contactShadow() {
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32),
    CONTACT_BLOB_MAT
  );
  blob.name = 'character-contact-blob';
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.018;
  blob.scale.set(0.72, 0.42, 1);
  blob.renderOrder = -1;
  return blob;
}

function legParts({ dress, shoes }, skin) {
  return {
    legL: group(-0.125, 0.36, 0, buildLeg(dress, shoes, skin)),
    legR: group(0.125, 0.36, 0, buildLeg(dress, shoes, skin)),
  };
}

function dressParts({ dress, fabricThumb }, skin) {
  const torso = group(0, 0.33, 0);
  buildTorso(torso, dress, skin);
  if (fabricThumb) {
    const colors = [dress.top, dress.skirt, dress.bottom, ...(dress.tiers || [])];
    const tones = new Set(colors.filter(c => typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c)).map(c => new THREE.Color(c).getHexString()));
    applyFabric(torso, fabricThumb, mesh => !!mesh.material?.color && tones.has(mesh.material.color.getHexString()));
  }
  return {
    torso, skirt: torso.userData.skirtNode || null,
    armL: group(-0.315, 0.72, 0, buildArm(dress, skin)),
    armR: group(0.315, 0.72, 0, buildArm(dress, skin)),
  };
}

function headParts(look, skin, refs) {
  const head = group(0, 0.75, 0);
  const hc = group(0, 0.35, 0);
  head.add(hc);
  hc.add(cbox(0.78, 0.68, 0.7, skin, 0, 0, 0, { r: 0.16 }));
  const eyeColor = look.eye || '#7a3f6b';
  const eyeM = mat(eyeColor, { rough: 0.32, emissive: eyeColor, ei: 0.08 });
  const eyes = [];
  const blush = [];
  for (const sx of [-1, 1]) {
    const e = group(sx * 0.17, -0.04, 0.351);
    e.add(cbox(0.105, 0.165, 0.03, eyeM, 0, 0, 0, { r: 0.014, ...ns }));
    e.add(cbox(0.04, 0.05, 0.012, '#ffffff', -0.02, 0.04, 0.014, { r: 0.005, rough: 0.08, emissive: '#ffffff', ei: 0.5, ...ns }));
    e.add(cbox(0.022, 0.022, 0.012, '#ffffff', 0.025, -0.045, 0.014, { r: 0.004, rough: 0.1, emissive: '#ffffff', ei: 0.42, ...ns }));
    // 第三颗星点与另两块高光同取左上主光方向（不随左右镜像），否则左眼会与右下小高光叠成一团。
    e.add(sph(0.016, '#fff8e8', -0.022, -0.038, 0.008, { rough: 0.1, emissive: '#ffffff', ei: 0.45, ...ns }));
    e.userData.base = [e.position.x, e.position.y];
    hc.add(e);
    eyes.push(e);
    const cheek = cbox(0.13, 0.065, 0.012, '#ffb3c1', sx * 0.275, -0.16, 0.349, { r: 0.006, opacity: 0.85, rough: 0.6, emissive: '#ff8da6', ei: 0.12, ...ns });
    hc.add(cheek);
    blush.push(cheek);
  }
  // 嘴单独成节点（不并进脸），表情靠缩放：微笑变宽、张嘴变高
  const mouth = group(0, -0.175, 0.35);
  mouth.add(cbox(0.075, 0.032, 0.012, '#e8718a', 0, 0, 0, { r: 0.006, rough: 0.52, emissive: '#e8718a', ei: 0.08, ...ns }));
  hc.add(mouth);
  const hairG = group();
  hc.add(hairG);
  const hairColor = look.hair?.color || '#57392b';
  const hairShade = look.hair?.shade || hairColor;
  const hairMat = mat(hairColor, { rough: 0.56, metal: 0.06, emissive: hairColor, ei: 0.06 });
  const hairShadeMat = mat(hairShade, { rough: 0.58, metal: 0.05, emissive: hairShade, ei: 0.05 });
  buildHair(hairG, look.hair ? { ...look.hair, color: hairMat, shade: hairShadeMat } : look.hair, refs);
  const accFrom = hc.children.length;
  if (look.acc && look.acc.acc !== 'none') buildAcc(hc, look.acc);
  const hairHalo = buildHairHalo(hc, hairG, hc.children.slice(accFrom));
  return { head, eyes, blush, mouth, hairHalo };
}

function backParts(look, skin, refs) {
  // 背饰悬在长发和蓬裙后方，缩小一点避免穿模。
  const back = group(0, 0.33, -0.3);
  back.scale.setScalar(0.94);
  if (look.back && look.back.back !== 'none') buildBack(back, look.back, refs);
  return { back };
}

const FULL_LOOK = [legParts, dressParts, headParts, backParts];
const ICON_PARTS = {
  hair: [headParts], acc: [headParts], shoes: [legParts],
  dress: [legParts, dressParts], back: [backParts],
};

function assembleLook(body, look, builders) {
  const refs = { hairSwing: [], wings: [], float: null };
  const skin = mat(look.skin || SKIN, { rough: 0.68, emissive: '#3a1a24', ei: 0.045 });
  const parts = { refs };
  for (const build of builders) Object.assign(parts, build(look, skin, refs));
  const { legL, legR, torso, armL, armR, head, back, eyes = [], mouth, hairHalo, skirt } = parts;
  const limbs = [legL, legR, torso, armL, armR, head, back].filter(Boolean);
  body.add(...limbs);
  body.traverse(node => { if (node.isMesh) node.castShadow = false; });

  // 眨眼、裙摆、翅膀等需要独立变换，只合并它们各自内部的静态几何。
  const keep = [...eyes, mouth, hairHalo, ...refs.hairSwing.map(x => x.node), ...refs.wings.map(x => x.node), refs.float, skirt].filter(Boolean);
  for (const part of limbs) mergeStatic(part, keep, { bakeColors: true });
  for (const node of keep) if (node !== skirt) mergeStatic(node, keep.filter(k => k !== node), { bakeColors: true });
  if (skirt) mergeStatic(skirt, [], { bakeColors: true });
  return parts;
}

export class Character {
  // 缩略图沿用角色的坐标、材质和合批，只构造取景需要的部位。
  static preview(look, category) {
    const onlyBack = category === 'back' && look.back?.back !== 'none';
    const root = group(), body = group();
    if (!onlyBack) root.add(contactShadow());
    root.add(body);
    const builders = category === 'back' && !onlyBack ? FULL_LOOK : ICON_PARTS[category];
    assembleLook(body, look, builders);
    return root;
  }

  constructor(look) {
    this.root = new THREE.Group();
    this.root.userData.noMerge = true; // 四肢要动，不参与静态合并
    // 角色的逐网格方向光阴影在手机端低频 shadow-map 更新时会跳变。
    // 用一个长期复用的脚下软 blob 作为稳定接触影，避免每帧创建/销毁阴影对象。
    this.shadowBlob = contactShadow();
    this.root.add(this.shadowBlob);
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.t = rand(10);
    this.phase = 0;
    this.move = 0; // 0..1 行走强度
    this.targetMove = 0;
    this.pose = 'idle';
    this.blinkT = rand(2, 4);
    this.setLook(look);
  }

  setLook(look) {
    this.look = look;
    const b = this.body;
    // 换装会重建合并后的静态几何；先释放上一套造型独占的合并网格，避免
    // 反复进出小游戏或临时睡衣时旧模型从渲染器里累积。
    for (const child of [...b.children]) {
      disposeSceneResources(child);
      b.remove(child);
    }
    Object.assign(this, assembleLook(b, look, FULL_LOOK));
    // 手部持物挂点（在 mergeStatic 后挂载，避免被静态几何合并吃掉）
    this.handL = group(0, -0.34, 0.08);
    this.handL.name = 'character-hand-left';
    this.armL.add(this.handL);
    this.handR = group(0, -0.34, 0.08);
    this.handR.name = 'character-hand-right';
    this.armR.add(this.handR);
  }

  setHandProp(side = 'R', prop = null) {
    const hand = side === 'L' ? this.handL : this.handR;
    if (!hand) return this;
    for (const child of [...hand.children]) {
      hand.remove(child);
    }
    if (prop) hand.add(prop);
    return this;
  }

  setPose(p) {
    if (this.pose === p) return;
    const prev = this.pose;
    this.pose = p; this.poseT = 0;
    this.fidget = null; this.idleClock = 0;
    // 欢呼有三种：举手跳、握拳、拍手；静态渲染固定用举手跳，保证立绘稳定
    if (p === 'cheer') this.cheerStyle = this.noEmotes ? 0 : pick([0, 0, 1, 2]);
    if (prev === 'sleep' && this._emote?.kind === 'zzz') this._emote.clear();
    // 浇水：手里空着就拿出小水壶，换别的姿势时收起（别人塞进手里的道具不动）
    if (p === 'water' && this.handR && !this.handR.children.length) this.handR.add(this._can ||= wateringCan());
    else if (prev === 'water' && this._can?.parent) this._can.parent.remove(this._can);
    const auto = POSE_EMOTES[p];
    // 循环符号（睡觉的 Zzz）代表持续状态，不受「刚冒过一个」的冷却限制
    if (auto && Math.random() < auto[1]) this.emote(pick(auto[0]), { loop: !!auto[2], life: auto[2] ? 1.9 : 1.7, force: !!auto[2] });
  }

  // 头顶符号（kind 见 character-emotes.js）。图标/立绘等静态渲染设 noEmotes 不显示；
  // 上一个符号刚冒出不久时，自动触发的不覆盖它（force 可强制换）。
  emote(kind, { life = 1.7, loop = false, force = false } = {}) {
    if (this.noEmotes || this.holdStill) return false;
    if (!force && this._emote?.kind && this.t - (this._emoteAt ?? -9) < 1.1) return false;
    if (!this._emote) this._emote = new EmoteBubble(this.root);
    this._emoteAt = this.t;
    return this._emote.show(kind, { life, loop });
  }

  clearEmote() { this._emote?.clear(); return this; }

  // 临时换一种表情（不改姿势），dur 秒后回到姿势自带的表情
  expression(name, dur = 1.6) {
    if (EXPRESSIONS[name]) { this.exprOverride = name; this.exprT = dur; }
    return this;
  }

  update(dt) {
    this.t += dt;
    this.back.position.y = 0.33 + Math.sin(this.t * 1.8) * 0.025; // 背饰轻轻上下浮动
    this.poseT = (this.poseT || 0) + dt;
    this.move = damp(this.move, this.targetMove, 10, dt);
    const mv = this.move;
    this.phase += dt * (6 + 6 * mv) * (mv > 0.02 ? 1 : 0);
    const s = Math.sin(this.phase), t = this.t;
    const idleW = 1 - mv;
    const breath = Math.sin(t * 1.85);

    let legA = s * 0.8 * mv;
    let armLx = -s * 0.7 * mv + Math.cos(t * 1.85) * 0.018 * idleW;
    let armRx = s * 0.7 * mv - Math.cos(t * 1.85) * 0.018 * idleW;
    let armLz = -0.065 - (breath * 0.024 + Math.sin(t * 0.92 + 0.6) * 0.01) * idleW;
    let armRz = 0.065 + (breath * 0.024 + Math.sin(t * 0.92 + 0.6) * 0.01) * idleW;
    let y = Math.abs(Math.cos(this.phase)) * 0.064 * mv + breath * 0.008 * (1 - mv * 0.45);
    let headZ = Math.sin(this.phase) * 0.045 * mv + (Math.sin(t * 0.75) * 0.024 + Math.sin(t * 1.9 + 1.2) * 0.008) * idleW;
    let headX = 0, headY = 0, bodyX = mv * 0.065 + breath * 0.01 * idleW, bodyZ = 0;
    let legLx = null, legRx = null, legLz = 0, legRz = 0;

    const p = this.pose, period = PHOTO_MOTION_PERIODS[p];
    if (p === 'idle') {
      headY = Math.cos(this.phase) * 0.03 * mv + (Math.sin(t * 0.52 + 0.8) * 0.045 + Math.sin(t * 1.15) * 0.015) * idleW;
      headX = Math.sin(this.phase * 2) * 0.022 * mv + (Math.sin(t * 1.85 - 0.4) * 0.018 - 0.008) * idleW;
      bodyZ = -s * 0.024 * mv + Math.sin(t * 0.85) * 0.008 * idleW;
    }
    // 拍照统一时钟在移动、拍别人、弹窗时暂停；图标仍可使用本地 poseT。
    if (period && this.photoPlayback?.active) this.photoPlayback.time += dt;
    const pt = period && this.photoPlayback ? this.photoPlayback.time : this.poseT;
    const q = period ? (pt % period) / period * Math.PI * 2 : 0;
    const rise = (1 - Math.cos(q)) / 2;
    if (p === 'cheer' && this.cheerStyle === 1) {
      // 握拳：右手一下下往上捶，左手收在腰前，跟着小跳
      const pump = Math.max(0, Math.sin(pt * 9));
      y += pump * 0.07;
      armRz = 2.2 + pump * 0.35; armRx = -0.2;
      armLx = -0.75; armLz = 0.35;
      headX = -0.08 - pump * 0.04; bodyZ = -0.04;
    } else if (p === 'cheer' && this.cheerStyle === 2) {
      // 拍手：双手在胸前开合，身体轻轻颠
      const clap = Math.sin(pt * 13);
      y += Math.abs(Math.sin(pt * 6.5)) * 0.04;
      armLx = armRx = -1.25; armLz = 0.42 + clap * 0.22; armRz = -armLz;
      headX = -0.06; headZ = Math.sin(pt * 3) * 0.04;
    } else if (p === 'cheer') {
      y += Math.abs(Math.sin(pt * 7)) * 0.16;
      armLz = -2.6 + Math.sin(pt * 14) * 0.2;
      armRz = 2.6 - Math.sin(pt * 14) * 0.2;
      armLx = armRx = 0;
      headX = -0.12;
    } else if (p === 'sleep') {
      // 家具互动：躺床前的短暂晚安动作，配合临时睡衣换装。
      y = -0.04 + Math.sin(pt * 2.2) * 0.012;
      // 身体横放在床面，根节点仍由 Town 的移动系统托管，起身时不会留下偏移。
      bodyX = -Math.PI / 2; headX = 0.18; headZ = Math.sin(pt * 1.4) * 0.035;
      armLx = armRx = -0.35; armLz = -0.2; armRz = 0.2;
    } else if (p === 'sit' || p === 'sit_eat' || p === 'sit_read') {
      // 真实屈腿坐姿（咖啡馆落座用餐、茶会招待、家居阅读）
      legLx = -Math.PI / 2;
      legRx = -Math.PI / 2;
      legLz = -0.05;
      legRz = 0.05;
      y = -0.16 + Math.sin(pt * 1.8) * 0.008;
      bodyX = -0.04;
      if (p === 'sit_eat') {
        armRx = -1.15 + Math.sin(pt * 6.5) * 0.26;
        armRz = -0.22;
        armLx = -0.62;
        armLz = 0.12;
        headX = 0.08 + Math.sin(pt * 6.5) * 0.055;
      } else if (p === 'sit_read') {
        armLx = armRx = -1.08;
        armLz = 0.24;
        armRz = -0.24;
        headX = 0.16 + Math.sin(pt * 1.2) * 0.02;
      } else {
        armLx = armRx = -0.38;
        armLz = 0.08;
        armRz = -0.08;
        if (!this.noEmotes) {
          // 坐着轻轻晃脚、偶尔转头看看
          legLx += Math.sin(t * 2.1) * 0.1; legRx += Math.sin(t * 2.1 + Math.PI) * 0.1;
          headY = Math.sin(t * 0.37) * 0.14; headZ = Math.sin(t * 0.61) * 0.03;
        }
      }
    } else if (p === 'wave') {
      armRz = 2.5 + Math.sin(pt * 10) * 0.35;
      armRx = 0;
      headZ = -0.08;
    } else if (p === 'work') {
      armLx = -1.25 + Math.sin(pt * 13) * 0.3;
      armRx = -1.25 - Math.sin(pt * 13) * 0.3;
      bodyX = 0.1;
      headX = 0.12;
    } else if (p === 'carry' || p === 'fish') {
      armLx = armRx = p === 'fish' ? -1.05 + Math.sin(pt * 2) * 0.04 : -1.3;
      armLz = 0.15; armRz = -0.15;
    } else if (p === 'reel') {
      armLx = -1.3 + Math.sin(pt * 22) * 0.12;
      armRx = -1.3 - Math.sin(pt * 22) * 0.12;
      armLz = 0.15; armRz = -0.15;
      bodyX = -0.14;
    } else if (p === 'row') {
      // 悠然钓场双人船：坐姿蹬腿屈伸 + 横向全身摆臂拉桨吃水(drive) + 压柄翘桨空中顺桨回位(recovery)
      const ph = Number.isFinite(this.rowPhase) ? this.rowPhase : pt * 5.8;
      const pw = Number.isFinite(this.rowPower) ? this.rowPower : 0.85;
      const dir = this.rowDir < 0 ? -1 : 1;
      const rc = Math.cos(ph), rs = Math.sin(ph);
      const driveW = Math.max(0, rs), recovW = Math.max(0, -rs);
      const lateral = -dir * rc * pw;
      const idleScull = (1 - pw) * Math.sin(t * 2.1);
      legLx = -1.32 + 0.24 * (1 - rc) * 0.5 * pw;
      legRx = -1.24 + 0.24 * (1 - rc) * 0.5 * pw;
      legLz = -0.07 + lateral * 0.06;
      legRz = 0.07 + lateral * 0.06;
      y = -0.14 + 0.03 * driveW * pw - 0.018 * recovW * pw + breath * 0.006 * (1 - pw);
      bodyX = 0.08 - 0.24 * driveW * pw + 0.18 * recovW * pw + idleScull * 0.025;
      bodyZ = -0.19 * lateral + idleScull * 0.018;
      const armPitch = -1.24 - 0.4 * driveW * pw + 0.48 * recovW * pw + idleScull * 0.05;
      const armSweep = 0.34 * lateral + idleScull * 0.04;
      armLx = armPitch - 0.05 * lateral;
      armRx = armPitch + 0.05 * lateral;
      armLz = 0.18 - 0.08 * driveW * pw + armSweep;
      armRz = -0.18 + 0.08 * driveW * pw + armSweep;
      headX = 0.07 + 0.1 * driveW * pw - 0.08 * recovW * pw;
      headY = 0.18 * lateral;
      headZ = -0.08 * lateral;
    } else if (p === 'sad') {
      headX = 0.3;
      armLx = armRx = 0.1;
      bodyX = 0.08;
    } else if (p === 'happy') {
      // Galgame 表情：开心。只做轻微上下雀跃（幅度约 cheer 的 1/4、photo_happy 的 1/5），
      // 配手臂微抬与头部微仰；立绘只在 24 帧里取一张静态图，所以动作必须慢而稳定。
      y += Math.abs(Math.sin(pt * 5)) * 0.045 + Math.sin(pt * 1.6) * 0.006;
      armLz = -0.5 - Math.sin(pt * 2.2) * 0.06; armRz = -armLz;
      armLx = armRx = -0.22;
      headX = -0.1 + Math.sin(pt * 1.6) * 0.015; headZ = Math.sin(pt * 1.1) * 0.025;
    } else if (p === 'think') {
      // Galgame 表情：思考。右手抬到下颌/嘴边，头微侧微低，上身略前倾。
      // 注意 armR 的 z 为负才往内收，armRx 负值才把手臂抬向身体前方。
      armRx = -1.7 + Math.sin(pt * 1.3) * 0.03; armRz = -0.34;
      armLx = -0.08; armLz = 0.08;
      headX = 0.05; headZ = 0.13; headY = -0.16;
      bodyX = 0.03;
    } else if (p === 'shy') {
      // Galgame 表情：害羞。双手收到胸前（不压到下巴）、肩膀内收、头微低侧转，极缓慢摇摆。
      armLx = armRx = -1.28; armLz = 0.34; armRz = -0.34;
      headX = 0.17 + Math.sin(pt * 0.6) * 0.008; headZ = 0.1; headY = 0.22 + Math.sin(pt * 0.5) * 0.03;
      bodyX = 0.04; bodyZ = Math.sin(pt * 0.45) * 0.01;
    } else if (p === 'water') {
      armRx = -1.1 + Math.sin(pt * 8) * 0.12;
      armRz = -0.1;
      bodyX = 0.12;
    } else if (p === 'pick') {
      const k = Math.sin(Math.min(pt * 5, Math.PI));
      bodyX = 0.5 * k;
      armLx = armRx = -1.2 * k;
      y -= 0.05 * k;
    } else if (p === 'twirl') {
      armLz = -1.2; armRz = 1.2;
    } else if (p === 'photo_think') {
      // 剧情立绘：一手托下巴、一手横在腰前，头歪着慢慢晃
      armRx = -1.72 + Math.sin(pt * 1.2) * 0.03; armRz = -0.36;
      armLx = -0.85; armLz = 0.62;
      headX = 0.06; headZ = 0.15 + Math.sin(pt * 0.9) * 0.02; headY = -0.18;
      bodyZ = 0.03; y = Math.sin(pt * 1.6) * 0.006;
    } else if (p === 'photo_cheer') {
      // 剧情立绘：右手握拳举高、左手收腰，动作慢而稳
      const pump = 0.5 + 0.5 * Math.sin(pt * 3);
      armRz = 2.35 + pump * 0.18; armRx = -0.15;
      armLx = -0.7; armLz = 0.38;
      headX = -0.1; headZ = -0.05; bodyZ = -0.03; y = pump * 0.02;
    } else if (p === 'photo_walk') {
      // 剧情立绘：迈步定格，前后脚与摆臂相反
      const sw = Math.sin(pt * 2.4) * 0.08;
      legLx = 0.42 + sw; legRx = -0.42 - sw;
      armLx = -0.42; armRx = 0.38; armLz = -0.12; armRz = 0.12;
      bodyX = 0.05; headZ = 0.04; y = 0.012;
    } else if (p === 'surprise') {
      // 吓一跳：一瞬间往上一弹、双手张开，然后定住
      const jolt = Math.exp(-pt * 6);
      armLz = -0.95 - jolt * 0.3; armRz = -armLz; armLx = armRx = -0.35;
      headX = -0.14; bodyX = -0.06 - jolt * 0.05; y += jolt * 0.08;
    } else if (p === 'photo_stand') {
      y = Math.sin(q) * 0.012; headZ = Math.sin(q) * 0.015;
      armLz = -0.07 - Math.sin(q) * 0.02; armRz = -armLz;
      if (this.photoPlayback?.handheld) { armRx = -1.45 + Math.sin(q) * 0.025; armRz = -0.25; }
    } else if (p === 'photo_happy') {
      y = rise * 0.18; armLz = -2.45 - Math.sin(q) * 0.22; armRz = -armLz;
      armLx = armRx = 0; legLz = -rise * 0.12; legRz = rise * 0.12; headX = -0.1; headZ = Math.sin(q) * 0.025;
    } else if (p === 'photo_twirl') {
      y = rise * 0.025; armLz = -1.15 - Math.sin(q * 2) * 0.12; armRz = -armLz;
      legLx = Math.sin(q) * 0.12; legRx = -legLx; headX = -0.05 + Math.sin(q) * 0.035; headZ = 0;
    } else if (p === 'photo_greeting') {
      y = Math.sin(q) * 0.01; armLz = -2.5 + Math.sin(q * 2) * 0.42; armLx = -0.25 + Math.sin(q) * 0.16;
      armRz = 0.15; armRx = -0.15; headZ = 0.1 + Math.sin(q) * 0.08; bodyZ = Math.sin(q) * 0.035;
    } else if (p === 'photo_heart') {
      y = Math.sin(q) * 0.015; armLx = armRx = -1 - rise * 0.42; armLz = 0.8 - rise * 0.33; armRz = -armLz;
      headX = 0.08; headZ = -0.07 + Math.sin(q) * 0.05; bodyX = -0.025 - rise * 0.06;
    } else if (p === 'photo_shy') {
      y = Math.sin(q) * 0.012; armLx = armRx = -1.85 - rise * 0.45; armLz = 0.12; armRz = -0.12;
      headY = Math.sin(q) * 0.3; headZ = -0.12 + Math.sin(q) * 0.07; headX = 0.08 + rise * 0.14; bodyZ = Math.sin(q) * 0.045;
    } else if (p === 'photo_salute') {
      y = Math.sin(q) * 0.008; armRx = -0.65 - rise * 1.8; armRz = 0.12 + rise * 0.2; armLx = -0.35; armLz = 0.5;
      headX = -0.12 * rise; headZ = 0; bodyX = -0.035 * rise;
    } else if (p === 'photo_star') {
      armLz = -0.8 - rise * 1.05; armRz = -armLz; armLx = armRx = 0;
      legLz = -0.08 - rise * 0.24; legRz = -legLz; y = -rise * 0.025; headX = -rise * 0.12; headZ = 0;
    } else if (p === 'photo_balance') {
      y = Math.sin(q) * 0.008; armLz = -1 - rise * 0.45; armRz = 0.9 + rise * 0.45; armLx = armRx = 0.2;
      legLx = 0.18 + rise * 0.72; legRx = 0.02; bodyX = 0.08 + rise * 0.14;
      bodyZ = -0.05 + Math.sin(q) * 0.025; headX = -0.1 - rise * 0.08; headZ = 0.06;
    } else if (p === 'photo_curtsy') {
      armLz = -0.35 - rise * 0.35; armRz = -armLz; armLx = armRx = -0.05 - rise * 0.1;
      legLx = -rise * 0.2; legRx = 0.1 + rise * 0.45; legRz = -rise * 0.2;
      y = -rise * 0.1; bodyX = rise * 0.32; headX = rise * 0.3; headZ = 0.08;
    }
    // 闲站久了偶尔做个小动作：左右张望、伸懒腰、换重心、点脚
    this._fidgetExpr = null; this._fidgetGaze = 0;
    if (p === 'idle' && !this.noEmotes && !this.holdStill) {
      if (mv > 0.05) { this.idleClock = 0; this.fidget = null; }
      else if (!this.fidget) {
        this.idleClock = (this.idleClock || 0) + dt;
        if (this.idleClock > (this.nextFidget ??= rand(5, 11))) {
          const [kind, dur] = pick(FIDGETS);
          this.fidget = { kind, dur, t: 0, dir: Math.random() < 0.5 ? -1 : 1 };
          this.idleClock = 0; this.nextFidget = rand(6, 13);
        }
      }
      const f = this.fidget;
      if (f) {
        f.t += dt;
        const u = Math.min(1, f.t / f.dur), env = Math.sin(Math.PI * u), mix = (a, b) => a + (b - a) * env;
        if (f.kind === 'look') {
          const glance = Math.sin(Math.PI * 2 * u) * Math.min(1, env * 2.5);
          headY += f.dir * 0.5 * glance; headX -= 0.03 * env;
          this._fidgetGaze = f.dir * 0.018 * glance;
        } else if (f.kind === 'stretch') {
          armLz = mix(armLz, -2.75); armRz = mix(armRz, 2.75); armLx = mix(armLx, 0.12); armRx = mix(armRx, 0.12);
          bodyX -= 0.09 * env; headX -= 0.18 * env; y += 0.025 * env;
          if (env > 0.55) this._fidgetExpr = 'joy';
        } else if (f.kind === 'sway') {
          const w = Math.sin(Math.PI * 3 * u) * env;
          bodyZ += 0.055 * w; headZ += 0.05 * w; legLz -= 0.05 * env; legRz += 0.05 * env;
        } else if (f.kind === 'tap') {
          legRx = -0.28 * Math.abs(Math.sin(f.t * 8)) * env; headZ += 0.03 * Math.sin(f.t * 8) * env;
        }
        if (u >= 1) this.fidget = null;
      }
    }
    const k = 1 - Math.exp(-(p === 'row' ? 28 : period ? 9 : 14) * dt);
    const L = (o, key, v) => (o.rotation[key] += (v - o.rotation[key]) * k);
    L(this.legL, 'x', legLx ?? legA);
    L(this.legR, 'x', legRx ?? -legA);
    L(this.legL, 'z', legLz);
    L(this.legR, 'z', legRz);
    L(this.armL, 'x', armLx);
    L(this.armR, 'x', armRx);
    L(this.armL, 'z', armLz);
    L(this.armR, 'z', armRz);
    L(this.head, 'z', headZ);
    L(this.head, 'x', headX);
    L(this.head, 'y', headY);
    L(this.body, 'x', bodyX);
    L(this.body, 'z', bodyZ);
    if (period || this.photoTurning) {
      // 绕身体中心持续转圈，不覆盖根节点朝向、移动方向或支架机位。
      const target = p === 'photo_twirl' ? q : 0;
      const delta = Math.atan2(Math.sin(target - this.body.rotation.y), Math.cos(target - this.body.rotation.y));
      this.body.rotation.y += Math.max(-dt * 5, Math.min(dt * 5, delta * k));
      this.body.rotation.y = Math.atan2(Math.sin(this.body.rotation.y), Math.cos(this.body.rotation.y));
      this.photoTurning = !!period || Math.abs(this.body.rotation.y) > 0.0001;
      if (!this.photoTurning) this.body.rotation.y = 0;
    }
    this.body.position.y += (y - this.body.position.y) * Math.min(1, k * 1.6);
    const breathWave = Math.sin(period ? q : t * 1.85);
    const chestExpand = 1 + breathWave * 0.01 * (1 - mv * 0.35);
    this.torso.scale.set(chestExpand, 1 + breathWave * (p === 'photo_stand' ? 0.018 : 0.014), chestExpand);
    if (this.hairHalo) this.hairHalo.rotation.x = Math.PI / 2 - HALO_TILT + breathWave * 0.025 - this.head.rotation.x * 0.22;

    const hk = 1 - Math.exp(-10 * dt);
    if (this.skirt) {
      const idleSkirt = p === 'idle' ? idleW : 0;
      const skX = 0.048 * mv + Math.sin(this.phase * 2 - 0.65) * 0.036 * mv + Math.sin(t * 1.85 - 0.5) * 0.012 * idleSkirt + (p === 'photo_twirl' ? 0.04 : 0);
      const skZ = Math.sin(this.phase - 0.55) * 0.045 * mv + Math.cos(t * 1.4) * 0.008 * idleSkirt;
      const skY = Math.cos(this.phase - 0.4) * 0.05 * mv + (p === 'photo_twirl' ? -0.06 : 0);
      this.skirt.rotation.x += (skX - this.skirt.rotation.x) * hk;
      this.skirt.rotation.z += (skZ - this.skirt.rotation.z) * hk;
      this.skirt.rotation.y += (skY - this.skirt.rotation.y) * hk;
    }

    for (const h of this.refs.hairSwing) {
      const lag = this.phase * 2 - 0.7 - h.amt * 0.25;
      const targetX = (0.17 * mv + Math.sin(t * 2.1 - h.amt * 0.5) * 0.028 + (0.5 + 0.5 * Math.sin(lag)) * 0.078 * mv) * h.amt;
      h.node.rotation.x += (targetX - h.node.rotation.x) * hk;
      const baseZ = h.baseZ ?? 0;
      const swayZ = baseZ + (h.baseZ !== undefined
        ? Math.sin(this.phase - 0.55 + baseZ * 9) * 0.11 * mv + Math.sin(t * 1.8 + baseZ * 5) * 0.018 * idleW
        : Math.sin(this.phase - 0.6 - h.amt * 0.2) * 0.045 * mv * h.amt + Math.cos(t * 1.5 + h.amt) * 0.012 * idleW * h.amt);
      h.node.rotation.z += (swayZ - h.node.rotation.z) * hk;
    }
    for (const w of this.refs.wings) w.node.rotation.y = w.sx * (w.slow ? 0.25 + Math.sin(t * 1.6) * 0.12 : 0.35 + Math.sin(t * (3 + mv * 5)) * 0.3);
    this.blinkT -= dt;
    const blink = this.blinkT < 0.12 ? 0.12 : 1;
    if (this.blinkT < 0) this.blinkT = rand(2.2, 5);
    this.updateFace(dt, p, blink);
    if (this._emote) {
      // 躺下/坐下时符号跟着头的高度走
      this._emote.height = p === 'sleep' ? 0.95 : p.startsWith('sit') || p === 'row' ? 1.78 : 2.02;
      this._emote.update(dt);
    }
  }

  // 脸：眼睛开合与大小、视线、嘴型、腮红按姿势（或临时 expression）平滑过渡；弯眼只在开心类姿势出现
  updateFace(dt, p, blink = 1) {
    if (this.exprT > 0) { this.exprT -= dt; if (this.exprT <= 0) this.exprOverride = null; }
    const name = this.exprOverride || this._fidgetExpr || POSE_EXPRESSION[p] || 'neutral';
    const ex = EXPRESSIONS[name] || EXPRESSIONS.neutral;
    if (name === 'neutral' && !this.noEmotes) {
      this.gazeT = (this.gazeT ?? rand(2, 4)) - dt;
      if (this.gazeT < 0) { this.gazeT = rand(2.2, 5); this.gazeX = Math.random() < 0.45 ? 0 : rand(-0.02, 0.02); }
    }
    const F = this.face || (this.face = { ...EXPRESSIONS.neutral });
    const fk = dt > 0 && !this.noEmotes ? 1 - Math.exp(-16 * dt) : 1; // 静态渲染一步到位
    for (const key of Object.keys(F)) {
      const target = key === 'gx' && name === 'neutral' ? (this.gazeX || 0) + (this._fidgetGaze || 0) : ex[key];
      F[key] += (target - F[key]) * fk;
    }
    for (const e of this.eyes) {
      const [bx, by] = e.userData.base || [e.position.x, e.position.y];
      e.scale.y = Math.min(blink, F.eyeY); e.scale.x = F.eyeX;
      e.position.x = bx + F.gx; e.position.y = by + F.gy;
    }
    if (this.mouth) this.mouth.scale.set(F.mx, F.my, 1);
    for (const b of this.blush) b.scale.set(F.blush, F.blush, 1);
  }
}

// 路人的随机造型
const NPC_HAIR = [['#6b4a3a', '#57392b'], ['#3d3550', '#2c2640'], ['#f3d08a', '#e3b85f'], ['#9ad0f5', '#74b6e6'], ['#c8e6a0', '#a8d07a'], ['#f2a65a', '#de8c3c'], ['#e9e3f5', '#cfc6e6']];
const NPC_DRESS = [
  { top: '#ffffff', sleeve: '#ffffff', sleeveLen: 0.4, skirt: '#8ec5f2', skirtLen: 0.3, flare: 1, collar: '#8ec5f2' },
  { top: '#ffe9a8', sleeve: '#ffe9a8', sleeveLen: 0.5, pants: '#7a8fc9', pantsLen: 0.24 },
  { top: '#c9b6f2', sleeve: null, skirt: '#c9b6f2', skirtLen: 0.36, flare: 1.1, belt: '#ffffff' },
  { top: '#9fe0c5', sleeve: '#9fe0c5', sleeveLen: 0.8, pants: '#f5efe6', pantsLen: 0.2, stripes: '#ffffff' },
  { top: '#ffb38a', sleeve: '#ffb38a', sleeveLen: 0.4, skirt: '#fff3e2', skirtLen: 0.32, flare: 1.05, buttons: '#ffffff' },
  { top: '#f5efe6', sleeve: '#f5efe6', sleeveLen: 0.45, pants: '#9c7a5e', pantsLen: 0.26, bib: '#9c7a5e', buttons: '#ffe27a' },
];
const NPC_SHOES = [{ color: '#8a6a55' }, { color: '#ffffff', sole: '#8ec5f2' }, { color: '#5c4558', sock: '#ffffff', sockH: 0.08 }, { color: '#e8a04a', boot: 0.14 }];
const NPC_ACC = [{ acc: 'none' }, { acc: 'none' }, { acc: 'straw', color: '#f3d9a0', band: '#ff8fb1' }, { acc: 'beret', color: '#6f9ad8' }, { acc: 'bow', color: '#ffd84f' }, { acc: 'chef', color: '#ffffff' }];
export function randomNpcLook(i = 0) {
  const [hc, hs] = NPC_HAIR[i % NPC_HAIR.length];
  return {
    skin: pick(['#ffe4d6', '#fbd5bd', '#f2c3a2', '#ffe9dd']),
    eye: pick(['#4a3b55', '#3f5a6b', '#5b4636']),
    hair: { hair: ['bob', 'twin', 'pony', 'bun', 'long', 'bob'][i % 6], color: hc, shade: hs, tie: '#ffffff' },
    dress: NPC_DRESS[i % NPC_DRESS.length],
    shoes: NPC_SHOES[i % NPC_SHOES.length],
    acc: NPC_ACC[(i * 5 + 2) % NPC_ACC.length],
    back: { back: 'none' },
  };
}

// 来访的原作角色：固定造型，对照游戏内人物画面做的方块版，不走随机路人模板
// 达达：浅金长发、粉色眼睛、头顶粉色爱心墨镜；白色泡泡袖衬衫配粉色背带和领结，浅蓝高腰裙
export const DADA_LOOK = {
  skin: '#ffe9dc', eye: '#e8607e',
  hair: { hair: 'long', color: '#f6e6b8', shade: '#e3cb8c', tie: '#ff8fb1' },
  dress: { top: '#f6f6fa', sleeve: '#f6f6fa', sleeveLen: 0.32, puff: true, straps: '#f08aa6', bow: '#e8607e', bowTails: true, skirt: '#a9c8f0', skirtLen: 0.4, high: true, flare: 1.05, hem: '#ffffff', wrist: '#ff9fbd' },
  shoes: { color: '#ffffff', sock: '#ffffff', sockH: 0.1 },
  acc: { acc: 'heartshades', color: '#ffb3cf', lens: '#ffd3e6' },
  back: { back: 'none' },
};
// 诺诺伊：红发侧马尾、圆框眼镜；白色短袖裙配深蓝背心，红色滚边，深色手套
export const NONOY_LOOK = {
  skin: '#ffe6d8', eye: '#4f9aa8',
  hair: { hair: 'pony', color: '#c9412f', shade: '#a53023', tie: '#2b2a33' },
  dress: { top: '#2c3350', sleeve: '#ffffff', sleeveLen: 0.32, puff: true, cuff: '#b03a35', collar: '#ffffff', skirt: '#ffffff', skirtLen: 0.38, flare: 1.1, hem: '#b03a35', gloves: '#2c3350', glovesLen: 0.1, buttons: '#d9b46a' },
  shoes: { color: '#5a3a2e', sock: '#ffffff', sockH: 0.12 },
  acc: { acc: 'roundglasses', color: '#3d3550', orn: '#2b2a33' },
  back: { back: 'none' },
};
// 小马尔克斯：姜橘色短发、卡其报童帽；白衬衫、深色领带、卡其围裙
export const MARQUES_LOOK = {
  skin: '#ffe2d0', eye: '#5b7fa8',
  hair: { hair: 'short', color: '#d9783c', shade: '#bd5f28' },
  dress: { top: '#fbfbf6', sleeve: '#fbfbf6', sleeveLen: 0.7, cuff: '#e9e4d6', collar: '#ffffff', apron: '#a9997a', straps: '#8a7a5c', pants: '#6f6354', pantsLen: 0.3, bow: '#4a3b3b' },
  shoes: { color: '#5a4636' },
  acc: { acc: 'newsboy', color: '#a9997a', brim: '#8a7a5c' },
  back: { back: 'none' },
};
// 莱拉：银灰偏紫的短发、棕色软呢帽；橄榄色外套配浅驼色翻领，米白衬衫，橘红领巾
export const LAILA_LOOK = {
  skin: '#ffe6d8', eye: '#8a7ab8',
  hair: { hair: 'short', fringe: 'swept', color: '#d9d4e6', shade: '#bdb6d0' },
  dress: { top: '#6b6b4e', sleeve: '#6b6b4e', sleeveLen: 1, cuff: '#d9b98a', collar: '#d9b98a', inner: '#fbf6ea', bow: '#e2623c', bowTails: true, belt: '#8a6a45', pants: '#57503c', pantsLen: 0.3 },
  shoes: { color: '#6e4a31', boot: 0.14, sole: '#4a3222' },
  acc: { acc: 'fedora', color: '#c98f4a', band: '#7a4f2a' },
  back: { back: 'none' },
};
// 乔万尼：灰绿色短发；深蓝外套、立起的白色高领、琥珀色内衬
export const GIOVANNI_LOOK = {
  skin: '#f7ddcc', eye: '#8a6ad0',
  hair: { hair: 'short', fringe: 'swept', color: '#7d8a82', shade: '#66736c' },
  dress: { top: '#2b3552', sleeve: '#2b3552', sleeveLen: 1, cuff: '#d9b46a', collar: '#f4f4f0', inner: '#c98a3c', belt: '#d9b46a', pants: '#1f2638', pantsLen: 0.3, gloves: '#1f2638', glovesLen: 0.1 },
  shoes: { color: '#1f2026' },
  acc: { acc: 'none' },
  back: { back: 'none' },
};

// ————————————————— 大喵 —————————————————
// 姿势分支切换时需要平滑接上的通道：[部件, 变换, 分量]
const MOMO_BLEND_KEYS = [['body', 'position', 'y'], ['body', 'rotation', 'z'], ['body', 'scale', 'y'], ['head', 'rotation', 'x'], ['head', 'rotation', 'y'], ['head', 'rotation', 'z']];
// 参考《无限暖暖》官方形象：直立的白色团子，戴黄色猫耳兜帽小斗篷，领口系红色蝴蝶结，
// 额前翘着一撮橘棕色呆毛，半睁的灰褐色眼睛、ω 嘴、两侧胡须，肚子上有个小小的 ×。
export class Momo {
  constructor(cloak = 'classic') {
    this.root = new THREE.Group();
    this.root.userData.noMerge = true; // 四肢、斗篷会动会换，不参与静态合并
    const b = (this.body = new THREE.Group());
    const inner = group(0, 0, 0, b);
    inner.scale.setScalar(0.74);
    this.root.add(inner);
    const white = mat('#fffdf8', { rough: 0.72, emissive: '#36221c', ei: 0.04 });
    const pink = mat('#ffc9d2', { rough: 0.72, emissive: '#36221c', ei: 0.04 });
    const W = white, DK = '#5a4a50';
    // 腿、身体、手
    this.legs = [];
    for (const sx of [-1, 1]) {
      const leg = cbox(0.15, 0.17, 0.17, W, sx * 0.11, 0.08, 0.01, { r: 0.06 });
      b.add(leg);
      this.legs.push(leg);
    }
    b.add(cbox(0.46, 0.42, 0.38, W, 0, 0.34, 0, { r: 0.17 }));
    b.add(cbox(0.07, 0.014, 0.01, DK, 0, 0.24, 0.193, { rz: 0.78, ...ns }));
    b.add(cbox(0.07, 0.014, 0.01, DK, 0, 0.24, 0.193, { rz: -0.78, ...ns }));
    this.arms = [];
    for (const sx of [-1, 1]) {
      const arm = group(sx * 0.24, 0.44, 0.02, cbox(0.11, 0.22, 0.12, W, 0, -0.09, 0, { r: 0.05 }));
      arm.rotation.z = sx * 0.3;
      b.add(arm);
      this.arms.push({ arm, sx });
    }
    this.tail = group(0, 0.2, -0.2, cbox(0.1, 0.1, 0.16, W, 0, 0, -0.05, { r: 0.045 }));
    b.add(this.tail);
    // 头
    this.head = group(0, 0.58, 0.02);
    const hgrp = this.head;
    hgrp.add(cbox(0.66, 0.56, 0.54, W, 0, 0.28, 0, { r: 0.22 }));
    for (const sx of [-1, 1]) {
      // 眼睛（半睁）与胡须
      hgrp.add(cbox(0.085, 0.09, 0.02, '#7d6c70', sx * 0.14, 0.27, 0.272, { r: 0.03, rough: 0.35, emissive: '#4a383d', ei: 0.08, ...ns }));
      hgrp.add(cbox(0.1, 0.035, 0.024, W, sx * 0.14, 0.315, 0.273, ns));
      hgrp.add(cbox(0.105, 0.014, 0.026, DK, sx * 0.14, 0.297, 0.274, ns));
      hgrp.add(cbox(0.03, 0.03, 0.022, '#ffffff', sx * 0.14 - 0.02, 0.275, 0.276, { r: 0.008, rough: 0.1, emissive: '#ffffff', ei: 0.45, ...ns }));
      hgrp.add(sph(0.012, '#fff3d1', sx * 0.14 + 0.018, 0.252, 0.278, { rough: 0.12, emissive: '#ffe49e', ei: 0.42, ...ns }));
      hgrp.add(cbox(0.2, 0.012, 0.012, DK, sx * 0.4, 0.22, 0.2, { rz: sx * 0.12, ...ns }));
      hgrp.add(cbox(0.2, 0.012, 0.012, DK, sx * 0.4, 0.16, 0.2, { rz: -sx * 0.1, ...ns }));
      hgrp.add(cbox(0.1, 0.045, 0.012, '#ffc9d2', sx * 0.22, 0.17, 0.268, { r: 0.006, opacity: 0.7, rough: 0.65, emissive: '#ff9eb0', ei: 0.1, ...ns }));
      // ω 嘴
      hgrp.add(cbox(0.04, 0.03, 0.02, DK, sx * 0.02, 0.16, 0.273, { r: 0.012, ...ns }));
    }
    hgrp.add(cbox(0.03, 0.02, 0.022, '#f3a0ad', 0, 0.19, 0.275, { r: 0.006, ...ns }));
    // 额前的橘棕色呆毛与灵动猫耳基底
    const tuftM = mat('#e8893a', { rough: 0.58, emissive: '#e8893a', ei: 0.06 });
    const tuft = group(0.02, 0.58, 0.22);
    tuft.add(cbox(0.07, 0.2, 0.06, tuftM, 0, 0.08, 0, { r: 0.025, rz: -0.35 }));
    tuft.add(cbox(0.06, 0.1, 0.055, tuftM, 0.08, 0.17, 0, { r: 0.02, rz: -1.1 }));
    hgrp.add(tuft);
    this.tuft = tuft;
    this.ears = [];
    for (const sx of [-1, 1]) {
      // 每款斗篷兜帽都罩住头顶：耳朵基座压低到兜帽顶块内，摆动到最大幅度也不刺出兜帽表面闪白点。
      const ear = group(sx * 0.21, 0.515, 0.03);
      ear.add(cbox(0.1, 0.1, 0.065, W, 0, 0.025, 0, { r: 0.032, rz: -sx * 0.24 }));
      ear.add(cbox(0.055, 0.06, 0.022, pink, 0, 0.022, 0.026, { r: 0.018, rz: -sx * 0.24, ...ns }));
      ear.rotation.z = -sx * 0.12;
      hgrp.add(ear);
      this.ears.push({ ear, sx });
    }
    b.add(hgrp);
    // 与暖暖同样将身体、脸部五官、呆毛与双耳各自内部的静态纯色零件按顶点烘焙合并，保留半透明腮红与可替换斗篷节点。
    const earNodes = this.ears.map((e) => e.ear);
    mergeStatic(b, [...this.legs, ...this.arms.map((a) => a.arm), this.tail, hgrp], { bakeColors: true });
    mergeStatic(hgrp, [this.tuft, ...earNodes], { bakeColors: true });
    mergeStatic(this.tuft, [], { bakeColors: true });
    for (const ear of earNodes) mergeStatic(ear, [], { bakeColors: true });
    this.t = 0;
    this.move = 0;
    this.targetMove = 0;
    this.phase = 0;
    this.pose = 'idle';
    this.poseT = 0;
    this.poseDur = 0;
    this.setCloak(cloak);
  }
  setPose(pose = 'idle', dur = 0) {
    const prev = this.pose;
    this.pose = pose || 'idle';
    this.poseT = 0;
    this.poseDur = dur > 0 ? dur : 0;
    if (prev !== this.pose) {
      if (prev === 'sleep' && this._emote?.kind === 'zzz') this._emote.clear();
      if (this.pose === 'cheer') this.emote(pick(['note', 'heart']));
      else if (this.pose === 'sleep') this.emote('zzz', { loop: true, life: 1.9 });
    }
    return this;
  }
  // 与暖暖同一套头顶符号，挂在团子头顶右上
  emote(kind, opts = {}) {
    if (this.noEmotes) return false;
    if (!this._emote) this._emote = new EmoteBubble(this.root, { height: 1.12, side: 0.32, scale: 0.36 });
    return this._emote.show(kind, opts);
  }
  setCloak(value) {
    const id = normalizeMomoCloak(value);
    // 斗篷是可替换的两个独立节点（身体 / 头部）。旧版在快速切换、热更新或
    // 某些存档恢复路径里可能把同一节点挂了两次，造成“穿模像有两只大喵”
    // 的残影。每次换装先按稳定标记清理宿主下所有旧斗篷，只保留当前引用。
    // 同款重复调用也要走一次去重，不能被早退挡住。
    const isCloakNode = (node) => {
      const data = node?.userData;
      return node === this.cloakBody || node === this.cloakHead
        || data?.momoCloak
        || node?.name === 'momo-cloak-body' || node?.name === 'momo-cloak-head';
    };
    const clearHost = (host, keep = null) => {
      for (const child of [...host.children]) {
        if (!isCloakNode(child) || child === keep) continue;
        host.remove(child);
        disposeSceneResources(child);
      }
    };
    const sameAttached = this.cloakId === id
      && this.cloakBody?.parent === this.body
      && this.cloakHead?.parent === this.head;
    if (sameAttached) {
      clearHost(this.body, this.cloakBody);
      clearHost(this.head, this.cloakHead);
      return this;
    }
    clearHost(this.body);
    clearHost(this.head);
    const next = buildMomoCloak(id);
    this.cloakId = id;
    this.cloakBody = next.body; this.cloakHead = next.head;
    this.body.add(next.body); this.head.add(next.head);
    return this;
  }
  // 姿势分支（趴窝 / 坐 / 欢呼 / 走跳）各自直接写位置与头部角度；分支切换时（例如欢呼计时结束、
  // 从坐姿起步）把上一帧显示值与新分支值的差作为残差指数衰减掉，避免身体一帧内弹落或扭头。
  update(dt) {
    const branch = this.animatePose(dt);
    const shown = this._poseShown || (this._poseShown = new Float32Array(MOMO_BLEND_KEYS.length));
    const resid = this._poseResid || (this._poseResid = new Float32Array(MOMO_BLEND_KEYS.length));
    const changed = this._poseBranch !== undefined && this._poseBranch !== branch;
    const decay = Math.exp(-9 * dt);
    for (let i = 0; i < MOMO_BLEND_KEYS.length; i++) {
      const [part, axis, key] = MOMO_BLEND_KEYS[i], node = this[part][axis];
      if (changed) resid[i] = shown[i] - node[key];
      else resid[i] *= decay;
      node[key] += resid[i];
      shown[i] = node[key];
    }
    this._poseBranch = branch;
    if (this._emote) { this._emote.height = this.pose === 'sleep' ? 0.82 : 1.12; this._emote.update(dt); }
  }
  animatePose(dt) {
    this.t += dt;
    if (this.poseDur > 0) {
      this.poseT += dt;
      if (this.poseT >= this.poseDur) {
        this.pose = 'idle';
        this.poseDur = 0;
        this.poseT = 0;
      }
    } else if (this.pose !== 'idle') {
      this.poseT += dt;
    }
    this.move = damp(this.move, this.targetMove, 8, dt);
    this.phase += dt * 13 * this.move;
    const rawHop = Math.abs(Math.sin(this.phase));
    const hop = Math.pow(rawHop, 0.82) * this.move;
    const idleW = 1 - this.move;
    const earTwitch = Math.pow(Math.max(0, Math.sin(this.t * 1.9)), 6) * 0.15;
    const p = this.pose;
    if (p === 'sleep' && this.move < 0.05) {
      // 趴窝打呼噜：身体下沉微倾、柔和呼吸起伏
      const sleepBreath = Math.sin(this.t * 2.1);
      this.body.position.y = -0.05 + sleepBreath * 0.014;
      this.body.scale.set(1 + sleepBreath * 0.012, 1 - sleepBreath * 0.01, 1 + sleepBreath * 0.012);
      this.body.rotation.x = damp(this.body.rotation.x || 0, 0.42, 10, dt);
      this.body.rotation.z = Math.sin(this.t * 1.1) * 0.03;
      this.head.rotation.z = 0.12 + Math.sin(this.t * 1.1) * 0.03;
      this.head.rotation.x = 0.06 + sleepBreath * 0.02;
      this.head.rotation.y = 0;
      this.tuft.rotation.z = Math.sin(this.t * 1.6) * 0.06;
      if (this.ears) for (const e of this.ears) { e.ear.rotation.z = -e.sx * (0.2 + sleepBreath * 0.04); e.ear.rotation.x = 0.08; }
      if (this.cloakHead) { this.cloakHead.rotation.z = sleepBreath * 0.01; this.cloakHead.rotation.x = 0.02; }
      for (const a of this.arms) a.arm.rotation.z = a.sx * 0.15;
      this.legs.forEach((l) => { l.position.y = 0.05; });
      if (this.tail) {
        this.tail.rotation.y = Math.sin(this.t * 1.8) * 0.18;
        this.tail.rotation.x = -0.04 + sleepBreath * 0.03;
        this.tail.rotation.z = 0;
      }
      return 'sleep';
    }
    if (p === 'sit' && this.move < 0.05) {
      const sitBreath = Math.sin(this.t * 1.8);
      this.body.position.y = -0.03 + sitBreath * 0.009;
      this.body.scale.set(1 - sitBreath * 0.006, 1 + sitBreath * 0.01, 1 - sitBreath * 0.006);
      this.body.rotation.x = damp(this.body.rotation.x || 0, -0.06, 10, dt);
      this.body.rotation.z = 0;
      this.head.rotation.z = Math.sin(this.t * 1.2) * 0.06;
      this.head.rotation.x = sitBreath * 0.02;
      this.head.rotation.y = Math.sin(this.t * 0.65) * 0.05;
      this.tuft.rotation.z = Math.sin(this.t * 2.2) * 0.1;
      if (this.ears) for (const e of this.ears) { e.ear.rotation.z = -e.sx * (0.12 + Math.sin(this.t * 2.6 + e.sx) * 0.06 + earTwitch); e.ear.rotation.x = 0; }
      if (this.cloakHead) { this.cloakHead.rotation.z = earTwitch * 0.22; this.cloakHead.rotation.x = 0; }
      for (const a of this.arms) a.arm.rotation.z = a.sx * 0.22;
      this.legs.forEach((l) => { l.position.y = 0.06; });
      if (this.tail) {
        this.tail.rotation.y = Math.sin(this.t * 3.2) * 0.28;
        this.tail.rotation.x = 0.06 + Math.cos(this.t * 1.6) * 0.04;
        this.tail.rotation.z = Math.sin(this.t * 1.6) * 0.05;
      }
      return 'sit';
    }
    if (p === 'cheer') {
      const bounce = Math.abs(Math.sin(this.t * 8.5));
      const stretch = (bounce - 0.4) * 0.08;
      this.body.position.y = bounce * 0.21;
      this.body.scale.set(1 - stretch * 0.45, 1 + stretch, 1 - stretch * 0.45);
      this.body.rotation.x = damp(this.body.rotation.x || 0, -0.08, 12, dt);
      this.body.rotation.z = Math.sin(this.t * 8.5) * 0.1;
      this.head.rotation.z = Math.sin(this.t * 8.5) * 0.08;
      this.head.rotation.x = -bounce * 0.08;
      this.head.rotation.y = 0;
      this.tuft.rotation.z = Math.sin(this.t * 12) * 0.25 + bounce * 0.25;
      if (this.ears) for (const e of this.ears) { e.ear.rotation.z = -e.sx * (0.08 + bounce * 0.22); e.ear.rotation.x = -bounce * 0.1; }
      if (this.cloakHead) { this.cloakHead.rotation.z = Math.sin(this.t * 8.5) * 0.03; this.cloakHead.rotation.x = -bounce * 0.04; }
      for (const a of this.arms) a.arm.rotation.z = a.sx * (2.1 + Math.sin(this.t * 15) * 0.25);
      this.legs.forEach((l, i) => (l.position.y = 0.08 + Math.max(0, Math.sin(this.t * 8.5 + i * Math.PI)) * 0.06));
      if (this.tail) {
        this.tail.rotation.y = Math.sin(this.t * 12) * 0.45;
        this.tail.rotation.x = 0.14 + bounce * 0.18;
        this.tail.rotation.z = Math.cos(this.t * 6) * 0.08;
      }
      return 'cheer';
    }
    const idleBreath = Math.sin(this.t * 2.1);
    const hopPitch = Math.cos(this.phase * 2) * 0.065 * this.move - 0.035 * this.move + idleBreath * 0.012 * idleW;
    const stretch = (hop - 0.35 * this.move) * 0.085 + idleBreath * 0.012 * idleW;
    this.body.rotation.x = damp(this.body.rotation.x || 0, hopPitch, 10, dt);
    this.body.position.y = hop * 0.175 + (0.5 + 0.5 * idleBreath) * 0.01 * idleW;
    this.body.scale.set(1 - stretch * 0.45, 1 + stretch, 1 - stretch * 0.45);
    this.body.rotation.z = Math.sin(this.phase) * 0.085 * this.move + Math.sin(this.t * 0.95) * 0.012 * idleW;
    this.head.rotation.z = Math.sin(this.t * 0.95) * 0.052 + Math.sin(this.phase) * 0.04 * this.move;
    this.head.rotation.y = Math.sin(this.t * 0.62 + 0.5) * 0.048 * idleW + Math.cos(this.phase) * 0.03 * this.move;
    this.head.rotation.x = Math.sin(this.t * 2.1 - 0.4) * 0.02 * idleW - Math.sin(this.phase * 2 - 0.5) * 0.055 * this.move;
    this.tuft.rotation.z = Math.sin(this.t * 2.4) * 0.12 + hop * 0.32;
    if (this.ears) {
      for (const e of this.ears) {
        const flick = Math.sin(this.t * 2.8 + e.sx * 1.2) * 0.055 + (e.sx > 0 ? earTwitch : earTwitch * 0.65);
        e.ear.rotation.z = -e.sx * (0.12 + flick + hop * 0.18);
        e.ear.rotation.x = Math.cos(this.t * 2.1 + e.sx * 0.8) * 0.045 + hop * 0.12;
      }
    }
    if (this.cloakHead) {
      this.cloakHead.rotation.z = Math.sin(this.t * 2.6) * 0.016 + earTwitch * 0.24;
      this.cloakHead.rotation.x = -hop * 0.045 + Math.sin(this.t * 1.9) * 0.012;
    }
    for (const a of this.arms) a.arm.rotation.z = a.sx * (0.3 + hop * 0.92 + Math.sin(this.t * 1.85) * 0.045);
    this.legs.forEach((l, i) => (l.position.y = 0.08 + Math.max(0, Math.sin(this.phase + i * Math.PI)) * 0.055 * this.move));
    if (this.tail) {
      this.tail.rotation.y = Math.sin(this.t * (2.3 + this.move * 6.4)) * (0.17 + this.move * 0.24);
      this.tail.rotation.x = 0.08 + Math.sin(this.t * 1.85 - 0.6) * 0.055 * idleW - Math.cos(this.phase * 2 - 0.5) * 0.15 * this.move;
      this.tail.rotation.z = Math.cos(this.t * (1.25 + this.move * 3.2)) * 0.055;
    }
    return 'move';
  }
}
