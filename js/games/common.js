// 小游戏公共部分：室内场景搭建、HUD、倒计时、结算
import { THREE, cbox, box, group, mat, glow, rboxGeo, disposeSceneResources } from '../core/kit.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { S, bus, addCoins, stat, styleBonus, flushSave, save } from '../core/state.js';
import { SHOPS, shopMult, SHOP_PAYOUT, MAX_STAGE, shopStarTargets } from '../data.js';
import { h, fmt, wait, tween } from '../core/util.js';
import { ui, svg } from '../ui/ui.js';
import { outfitFx } from '../live/effects.js';
import { addFertilizer } from '../shared/save-compat.js';
import { getDailySupport } from '../shared/momo-fortune.js';
import { completedShifts, emptyShiftKey } from '../shared/shift-progress.js';
import { rollCraftDrops, craftDropLines, eggFor, hasEgg, eggBonus } from '../shared/craft-mats.js';
import { planOf, assistOf, planPressure, waveAt, waveIndexAt, planRisk, planFailureTimeline, planKeepsakes, planCollection, normalizeEndlessKeys, assistEffect, cheerFraction } from '../shared/endless-slices.js';
import { shiftStamp, stampBook, stampVerdict } from '../shared/shift-stamps.js';
import { chooseEndlessShift } from './endless-prep.js';
import { recordSupplyChain, activeSupplyChain, flowStageAt, SHOP_STAGE_TOOLS, stageToolState, SHOP_VARIANTS, shopShiftResult, stageBrief, shopStageReview } from '../shared/shops.js';
import { ShopFocus } from './shop-focus.js';
import { shopPanorama } from './shop-panorama.js';
import { buzz } from '../ui/press-feedback.js';
import { setText } from '../ui/components/presentation.js';
import { gameQuitButton } from '../ui/components/game-quit.js';

const SHOP_PRAISE = {
  cafe: '杯沿还冒着热气呢，下回我带朋友一起来！',
  flower: '这束花正好放在窗台上，明早一睁眼就能看见。',
  bakery: '刚走过街角就闻到麦香，果然赶上了这一炉！',
  fish: '这一船收获够大家围着码头聊好久了！',
  tailor: '转身时裙摆刚好跟上最后一拍，太漂亮了！',
  bistro: '一桌菜齐了，趁热开动！',
};

function closingWords(game, stars, receipt) {
  const stamp = receipt?.stamp;
  if (stamp && !stamp.complete) {
    if (stamp.current >= stamp.need) return '手艺已经达标，再拿到营业分就能盖章了。';
    return `${stamp.name} · 本班${stamp.progress}，下次可以再试一次。`;
  }
  if (stamp?.complete && !stamp.owned) return `「${stamp.name}」收进了章册！换个班次或帮手，还能遇到新的挑战。`;
  if ((receipt || stars >= 3) && SHOP_PRAISE[game.id]) return SHOP_PRAISE[game.id];
  return stageBrief(game.id, game.stage || 1).learn;
}

const MOMO_ACTIONS = { cafe: '补货', bakery: '控温', flower: '绽放', fish: '绞盘', tailor: '快缝', bistro: '帮厨' };
const MOMO_HINTS = {
  cafe: '补满备货与黄金咖啡、收取柜台噗灵、恢复客人耐心',
  bakery: '把现有未烤焦面包调至完美火候，并恢复客人耐心',
  flower: '清光棋盘杂草、绽放特殊花束并回满客人耐心',
  fish: '启动黄金涡轮绞盘秒拉重物并聚拢高价大鱼',
  tailor: '自动缝好判定线附近最多四颗纽扣，包含长针脚',
  bistro: '大喵副厨切好案板上的菜、看住煮好的锅、洗净脏盘并恢复订单耐心',
};

// 把底部操作栏整体缩放到屏幕放得下：宽度不超出屏幕，高度不超过屏幕的 maxH
// 用 zoom 而不是 transform：点击区域和看到的一致
// 缩放比写到 --fit-zoom：触屏下小按钮用 calc(44px / var(--fit-zoom)) 抵消缩放，缩放后实际热区仍 ≥44px；
// 按钮变高会让整条变高，所以按“最新缩放比”重测几轮再定。
export function fitToScreen(el, signal, maxH = 0.5) {
  const fit = () => {
    if (!el.isConnected) return;
    el.style.zoom = '';
    el.style.setProperty('--fit-zoom', '1');
    if (!el.offsetWidth) return;
    const cs = getComputedStyle(document.documentElement);
    const pad = 12 + (parseFloat(cs.getPropertyValue('--sal')) || 0) + (parseFloat(cs.getPropertyValue('--sar')) || 0);
    let z = 1;
    for (let i = 0; i < 4; i++) {
      const next = Math.min(1, (window.innerWidth - pad) / el.offsetWidth, (window.innerHeight * maxH) / el.offsetHeight);
      if (Math.abs(next - z) < 0.004) { z = next; break; }
      z = next;
      el.style.setProperty('--fit-zoom', z.toFixed(3));
    }
    el.style.zoom = z < 0.995 ? z.toFixed(3) : '';
  };
  requestAnimationFrame(fit);
  setTimeout(fit, 400);
  window.addEventListener('resize', fit, { signal });
  return fit;
}

// 棋盘格地板 + 三面墙
export function buildRoom(scene, o) {
  const W = o.w ?? 18, D = o.d ?? 13, z0 = o.z0 ?? -7.5;
  const floor = box(W, 0.4, D, o.floorA, 0, -0.4, z0 + D / 2, { r: 0.05, cast: false });
  scene.add(floor);
  const n = Math.floor((W * D) / 2);
  const tiles = new THREE.InstancedMesh(rboxGeo(0.98, 0.04, 0.98, 0.018), mat(o.floorB), n);
  const d = new THREE.Object3D();
  let i = 0;
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
    if ((x + z) % 2 || i >= n) continue;
    d.position.set(-W / 2 + x + 0.5, 0.0, z0 + z + 0.5);
    d.updateMatrix();
    tiles.setMatrixAt(i++, d.matrix);
  }
  tiles.count = i;
  tiles.receiveShadow = true;
  scene.add(tiles);
  const H = o.h ?? 7;
  scene.add(box(W + 0.8, H, 0.5, o.wall, 0, 0, z0 - 0.25, { r: 0.05, cast: false }));
  scene.add(box(W + 0.82, 1.5, 0.56, o.trim, 0, 0, z0 - 0.25, { r: 0.05, cast: false }));
  scene.add(box(W + 0.84, 0.16, 0.6, '#ffffff', 0, 1.5, z0 - 0.25, { r: 0.05, cast: false }));
  for (const sx of [-1, 1]) {
    scene.add(box(0.5, H, D, o.wall, sx * (W / 2 + 0.25), 0, z0 + D / 2, { r: 0.05, cast: false }));
    scene.add(box(0.56, 1.5, D, o.trim, sx * (W / 2 + 0.25), 0, z0 + D / 2, { r: 0.05, cast: false }));
  }
  scene.background = new THREE.Color(o.bg || o.wall);
}
export function roomLights(scene, o = {}) {
  scene.add(new THREE.HemisphereLight(o.sky || 0xffffff, o.ground || 0xffe2d6, o.hemi ?? 1.15));
  const sunColor = o.color ?? (typeof o.sun === 'number' && o.sun > 20 ? o.sun : 0xfff3e2);
  const sunIntensity = typeof o.sun === 'number' && o.sun <= 20 ? o.sun : 2.5;
  const s = new THREE.DirectionalLight(sunColor, sunIntensity);
  s.position.set(-5, 11, 8);
  s.castShadow = true;
  s.shadow.mapSize.set(app.shadowSize, app.shadowSize);
  const c = s.shadow.camera;
  c.left = -12; c.right = 12; c.top = 12; c.bottom = -12; c.near = 1; c.far = 40;
  s.shadow.bias = -0.0004;
  s.shadow.normalBias = 0.04;
  scene.add(s);
}
export function wallWindow(w = 2.4, hgt = 2.2, curtain = '#ffc2d6') {
  const g = group();
  g.add(cbox(w + 0.3, hgt + 0.3, 0.16, '#ffffff', 0, 0, 0, { r: 0.07 }));
  g.add(cbox(w, hgt, 0.18, glow('#dff3ff', '#bfe6ff', 0.55, 0.55), 0, 0, 0.01, { r: 0.05, cast: false }));
  g.add(cbox(0.08, hgt, 0.2, '#ffffff', 0, 0, 0.02, { cast: false }));
  g.add(cbox(w, 0.08, 0.2, '#ffffff', 0, 0, 0.02, { cast: false }));
  g.add(cbox(w + 0.7, 0.18, 0.24, '#ffffff', 0, hgt / 2 + 0.3, 0.08, { r: 0.06 }));
  for (const sx of [-1, 1]) {
    g.add(cbox(0.5, hgt + 0.3, 0.14, curtain, sx * (w / 2 + 0.1), 0.05, 0.12, { r: 0.07 }));
    g.add(cbox(0.56, 0.14, 0.18, '#ffffff', sx * (w / 2 + 0.1), -hgt * 0.2, 0.13, { r: 0.05 }));
  }
  return g;
}
export function shelf(w = 3, items = []) {
  const g = group();
  g.add(cbox(w, 0.14, 0.6, '#ffffff', 0, 0, 0, { r: 0.05 }));
  for (const sx of [-1, 1]) g.add(cbox(0.1, 0.3, 0.5, '#f0d6d8', sx * (w / 2 - 0.3), -0.2, 0, { r: 0.03 }));
  items.forEach((m, i) => {
    m.position.set(-w / 2 + (i + 0.5) * (w / items.length), 0.07, 0);
    g.add(m);
  });
  return g;
}
export const jar = (c, hgt = 0.5) => group(0, 0, 0, box(0.34, hgt, 0.34, c, 0, 0, 0, { r: 0.1 }), box(0.3, 0.08, 0.3, '#ffffff', 0, hgt, 0, { r: 0.03 }));
export const plantPot = (c = '#8fd694') => group(0, 0, 0, box(0.34, 0.3, 0.34, '#f4b99a', 0, 0, 0, { r: 0.07 }), cbox(0.5, 0.46, 0.5, c, 0, 0.52, 0, { r: 0.16 }), cbox(0.3, 0.3, 0.3, '#a9e3a0', 0.12, 0.8, 0.05, { r: 0.1 }));

// 局内左右两侧常驻的 HUD 列（左：金币/连击/加成与花语工具胶囊；右：暂停与花店双人包装台）在屏幕上的外框。
function measureSideHud(hudEl) {
  const cols = [{ left: true, top: Infinity, bottom: -Infinity, right: -Infinity }, { left: false, top: Infinity, bottom: -Infinity, x: Infinity }];
  if (!hudEl) return [];
  const mid = window.innerWidth / 2;
  for (const el of hudEl.querySelectorAll('.gcombo > *, .fl-guide > *, .fl-pack:not([hidden]), .gquit')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || el.classList.contains('hide')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const c = cols[r.left + r.width / 2 < mid ? 0 : 1];
    c.top = Math.min(c.top, r.top); c.bottom = Math.max(c.bottom, r.bottom);
    if (c.left) c.right = Math.max(c.right, r.right); else c.x = Math.min(c.x, r.left);
  }
  return cols.filter((c) => c.bottom > c.top);
}

export class MiniGame {
  constructor(game, shopId, o = {}) {
    this.game = game;
    this.id = shopId;
    this.shop = SHOPS[shopId] || { id: shopId, name: shopId === 'bistro' ? '奇妙料理屋' : '麦香面包房', style: 'cool', color: '#ff7657', upgrade: [600, 1500, 3200, 6000] };
    if (!S.shops[shopId]) S.shops[shopId] = { lv: 1, best: 0, plays: 0 };
    this.lv = S.shops[shopId].lv;
    this.outfit = { ...S.outfit }; // 本局的穿搭与套装加成只在入场时取一次
    this.fx = (key) => outfitFx(this.outfit, key);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(o.fov ?? 30, 1, 0.5, 120);
    this.baseFov = o.fov ?? 30;
    this.post = { tilt: 2.4, vig: 0.24, bloom: 0.22, ...(o.post || {}) };
    this.duration = o.duration ?? 70;
    this.time = this.duration;
    this.score = 0;
    this.combo = 0;
    this.state = 'intro';
    // 营业模式：关卡（限时、每关有目标）/ 无尽（不限时，失误扣爱心，扣完打烊）
    const po = game.playOpts || {};
    this.mode = po.mode === 'endless' ? 'endless' : 'level';
    this.endless = this.mode === 'endless';
    // 联机房间、训练营、无尽模式不采用本地自选的客流与地形。
    this.localLevel = !po.net && !po.camp && (po.mode || 'level') === 'level';
    this.shiftTheme = this.localLevel && po.variant ? SHOP_VARIANTS[shopId]?.find(v => v.id === po.variant) : null;
    this.shiftCount = 0;
    this.coop = po.coop !== undefined ? !!po.coop : S.settings?.shopCoop === true;
    this.partnerAITime = 0;
    this.duo = { chain: 0, max: 0, last: null, lastAt: -99, bonus: 0, actor: null, actorAt: -99 };
    this.dualSyncCount = 0;
    const cleared = S.shops[shopId].stage || 0;
    this.stage = this.endless ? 0 : Math.max(1, Math.min(MAX_STAGE, po.stage || cleared + 1));
    this.elapsed = 0;
    // 本局的分工组合与副手专长：只活在实例上，结算完就没了，不进永久数值
    this.plan = planOf((this.endless && po.endlessPlan) || o.endlessPlan || 'duo');
    this.assist = assistOf((this.endless && po.endlessAssist) || o.endlessAssist || this.plan.assist);
    this.failLog = [];
    this._waveIndex = -1;
    // 分工带来的爱心在 choosePlan() 里统一加，避免开局选完又加一次
    this.lives = this.maxLives = (o.lives || 3) + (this.endless ? this.fx('lion') : 0);
    this.starAt = shopStarTargets(shopId,this.stage,o.stars);
    this.abort = new AbortController();
    this.paused = false;
    this.perks = {};
    this.tweens = new Set();
    // 大喵应援技能与神社今日吉签加成
    const support = getDailySupport(S);
    this.momoEnergy = support.momoEnergy;
    this.momoSkillsUsed = 0;
    this.fortuneLv = support.fortuneLv;
    this.fortuneBonus = support.fortuneBonus;
    this.rareDropBonus = support.rareDropBonus;
    game.liveHooks?.onGameInit?.(this); // 子类准备菜单、棋盘之前固定本局规则
  }
  // 压力系数：关卡越靠后、无尽撑得越久，节奏越快（各小游戏拿它去除间隔、乘速度）
  get pressure() {
    if (!this.endless) return (1 + (this.stage - 1) * 0.035) * (this.slow ? 0.8 : 1);
    // 客流 / 复杂度 / 资源 / 喘口气 轮流当压力源，不再一路同速叠压
    return planPressure({ elapsed: this.elapsed, plan: this.plan?.id || 'duo', slow: !!this.slow }).value;
  }
  // 强化「邻桌夸夸」：送对一单，其余等着的客人心情也好一点。各店在成交后调用。
  cheerWaiting() {
    const gain = cheerFraction(this.perks?.chatter || 0);
    if (!gain) return;
    for (const c of [...(this.customers || []), ...(this.orders || [])]) {
      if (!Number.isFinite(c?.max) || !(c.patience > 0) || (c.state && c.state !== 'wait')) continue;
      c.patience = Math.min(c.max, c.patience + c.max * gain);
    }
  }
  // 当前无尽营业波次。CafeGame 自己使用 `wave` 保存订单主题，不能占用这个通用属性名。
  get endlessWave() {
    if (this.id === 'tailor' || this.id === 'fish') return null;
    return waveAt(this.elapsed);
  }
  get playing() { return this.state === 'play' && !this.paused && !this.dead; }
  pause() {
    if (!this.playing) return false;
    this.onPause?.();
    this.paused = true;
    this.syncMomoSkill();
    this.cancelDrag?.();
    audio.pauseMusic();
    this.hudEl.querySelector('.gquit').disabled = true;
    return true;
  }
  resume(force = false) {
    if (!this.paused || this.dead) { this.pendingResume = null; return false; }
    // 倒数、长按恢复等异步回调不能越过后台/旋转暂停。只记录实际
    // 请求过的恢复，不把原来手动暂停或等待选卡的局面自动恢复。
    if (app.suspended) {
      this.pendingResume = { force: force || !!this.pendingResume?.force };
      return false;
    }
    force = force || !!this.pendingResume?.force;
    this.pendingResume = null;
    if (this.onResume?.(force) === false && !force) return false;
    this.paused = false;
    this.syncMomoSkill();
    audio.resumeMusic();
    this.hudEl.querySelector('.gquit').disabled = false;
    return true;
  }
  resumeAfterSuspension() {
    if (!this.pendingResume) return false;
    return this.resume(this.pendingResume.force);
  }
  async waitForAppResume() {
    while (app.suspended && !this.dead) await wait(0.1);
    return !this.dead;
  }
  // 暂停之后回到游戏前先数 3、2、1（选完强化时用），手慢也来得及接上节奏；倒数期间仍然是暂停状态
  async resumeCountdown() {
    if (!this.paused) return false;
    if (this.resuming) return this.resuming;
    this.resuming = (async () => {
      for (const t of ['3', '2', '1']) {
        if (this.dead || !this.paused || !(await this.waitForAppResume())) break;
        this.countEl.replaceChildren(h('span', {}, t));
        audio.sfx('tick');
        await wait(0.6);
      }
      const ready = await this.waitForAppResume();
      if (!this.dead) this.countEl.replaceChildren();
      this.resuming = null;
      return ready ? this.resume() : false;
    })();
    return this.resuming;
  }
  // 钓鱼甩竿等异步补间也跟随本局暂停；离开小游戏后释放，避免旧回调继续修改场景
  tween(o) {
    const tw = tween({ ...o, paused: () => this.paused, done: () => { this.tweens.delete(tw); if (!this.dead) o.done?.(); } });
    this.tweens.add(tw);
    return tw;
  }
  // 无尽模式里的一次失误
  loseLife(reason = this.lastMissWhy || '漏单') {
    buzz([30, 40, 30]);
    if (!this.endless || !this.playing) return;
    if (this.shield > 0) { this.shield--; return; }
    this.failLog.push({ t: this.elapsed, why: reason });
    this.lives = Math.max(0, this.lives - this.plan.missCost);
    this.renderLives();
    this.timerEl.classList.remove('hurt');
    void this.timerEl.offsetWidth;
    this.timerEl.classList.add('hurt');
    if (this.lives <= 0) this.finish();
  }
  renderLives() {
    if (!this.endless || !this.livesEl) return;
    const bar = this.livesEl;
    bar.setAttribute('aria-label', `剩余爱心 ${this.lives} / ${this.maxLives}`);
    bar.classList.toggle('many', this.maxLives > 5);
    while (bar.childElementCount < this.maxLives) bar.append(h('i', { 'aria-hidden': 'true' }, svg('heart')));
    while (bar.childElementCount > this.maxLives) bar.lastElementChild.remove();
    for (let i = 0; i < this.maxLives; i++) bar.children[i].classList.toggle('on', i < this.lives);
  }
  on(target, ev, fn, opt = {}) {
    const { whilePaused = false, ...options } = opt;
    target.addEventListener(ev, (e) => { if (whilePaused || !this.paused || !/^(pointer|key)/.test(ev)) fn(e); }, { ...options, signal: this.abort.signal });
  }

  setCoop(enabled) {
    this.coop = enabled === true;
    this.partnerAITime = 0;
    S.settings ||= {};
    S.settings.shopCoop = this.coop;
    save();
    this.syncCoopMode();
    this.onCoopToggle?.(this.coop);
  }
  syncCoopMode() {
    if (!this.coopEl) return;
    this.coopEl.classList.toggle('active', this.coop);
    this.coopEl.replaceChildren(this.coop ? '🤝双人同乐 ' : '🐾搭档协力 ', h('b', {}, this.coop ? 'P1+P2' : 'AI辅助'));
    const role = { cafe: '你备餐，AI自动送出配齐的托盘并收小费', flower: '点单优先配花，手动三连交单，搭档安抚客人', tailor: '你负责左两轨，AI负责右两轨和右轨长针脚', fish: '你瞄准抛钩抓鱼寻宝，AI负责声呐聚鱼与涡轮助拉', bakery: '你看火交单，AI负责临界降温与糖霜', bistro: '搭档接力你准备的菜，切换到备菜就由你装盘送出' }[this.id];
    const duo = { cafe: 'P1 鼠标/数字键备餐；P2 ←/→ 选桌、↑ 换排、回车上菜收小费', flower: 'P1 消消乐集花 → 传送筐 → P2 选纸捆扎 · 金剪共用', tailor: 'P1 左两轨 D/F；P2 右两轨 J/K', fish: 'P1 瞄准抛钩抓取游鱼珍宝；P2 F 声呐聚鱼与涡轮卷线助拉', bakery: 'P1 1/2入炉、空格出炉、Q/W/E交单；P2 回车裱花、↓ 降温', bistro: this.endless ? '1P WASD 走位、数字键取料、C 切配、E 下锅、B 冷拼；2P 方向键走位、J 装盘、K 淋酱、L 洗盘、回车出餐' : '触屏左右各一组。1P WASD、空格拿放、E 切洗、R 抛投。2P 方向键、回车拿放、右 Shift 切洗、逗号抛投' }[this.id];
    this.coopEl.title = `${this.coop ? `同一台设备两人合玩：${duo}` : role}；要切换请在开店前的店铺面板里选`;
    this.coopEl.setAttribute('aria-label', this.coopEl.title);
  }
  runPartnerAI(dt, action, interval = 0.85) {
    if (!this.playing || this.coop) return false;
    this.partnerAITime = (this.partnerAITime || 0) + dt;
    if (this.partnerAITime < interval) return false;
    this.partnerAITime = 0;
    action();
    return true;
  }

  refreshShopSky() {
    if (!this.scene.userData.shopShelves) return;
    const setting = this.shiftTheme?.id === 'rain' ? 'rain' : this.env?.night ? 'night' : this.theme || '';
    const prior = this.scene.background;
    if (prior?.isTexture && prior.userData.setting === setting) return;
    const next = shopPanorama(this.id, setting, app.quality);
    if (!next) return;
    if (prior?.isTexture && prior.userData.setting !== undefined) prior.dispose();
    this.scene.background = next;
  }
  mountHUD(extra = []) {
    this.refreshShopSky();
    this.timerFill = h('i');
    this.timerNum = h('b', {}, this.endless ? '0:00' : this.duration);
    this.livesEl = h('span', { class: 'glives', role: 'img' });
    this.timerEl = h('div', { class: 'gtimer' + (this.endless ? ' endless' : '') }, this.timerFill, this.timerNum, this.endless ? this.livesEl : null);
    this.renderLives();
    if (this.endless) {
      this.waveLabel = h('b');
      this.perkClock = h('span');
      this.shiftStatus = h('div', { class: 'gshift-status' }, this.waveLabel, this.perkClock);
    }
    this.scoreEl = h('span', { class: 'num' }, '0');
    this.comboEl = h('div', { class: 'cb zero bento-tile' }, '连击 ×0');
    this.rushEl = h('div', { class: 'grush-pill bento-tile hide' }, '🔥 狂热 ×1.25');
    this.duoEl = h('div', { class: 'gduo-pill bento-tile hide', title: '两位玩家交替完成订单会累积默契；每满 3 次有额外奖励' }, '🤝 默契 ×0');
    this.countEl = h('div', { class: 'count' });
    // 工坊熟练度等级（F4）：按历史游玩局数与累计星数计算 Lv.1~Lv.5，每级提供 +2% 永久营收加成
    const st = S.shops[this.id] || { lv: 1, plays: 0, stars: {} };
    const starSum = Object.values(st.stars || {}).reduce((a, b) => a + b, 0);
    this.masteryLv = Math.min(5, 1 + Math.floor((completedShifts(S, this.id) + starSum) / 8));
    this.masteryBonus = (this.masteryLv - 1) * 0.02;
    // 穿搭加成：开局大字提醒，局内左上角常驻
    const bn = (this.bonus = styleBonus(this.id, this.outfit)), sn = bn.style.name;
    this.bonusEl = h('div', { class: 'gbonus bento-tile' + (bn.n ? ' on' : ''), style: { '--c': bn.style.color } }, `${sn}穿搭 `, h('b', {}, `+${bn.pct}%`));
    this.masteryEl = h('div', { class: 'gbonus on gmastery bento-tile', style: { '--c': this.shop.color } }, `熟练 Lv.${this.masteryLv}`, this.masteryBonus > 0 ? h('b', {}, ` +${Math.round(this.masteryBonus * 100)}%`) : null);
    const egg = hasEgg(S, this.id) ? eggFor(this.id) : null;
    this.eggEl = egg ? h('div', { class: 'gbonus on gegg bento-tile', style: { '--c': '#e9c463' }, title: `${egg.name}：${egg.story}`, 'data-egg': egg.id }, `${egg.icon} `, h('b', {}, '+3%')) : null;
    this.fortuneEl = this.fortuneLv ? h('div', { class: 'gbonus on gfortune bento-tile', style: { '--c': '#e9a520' } }, `⛩️${this.fortuneLv} `, h('b', {}, `+${Math.round(this.fortuneBonus * 100)}%`)) : null;
    this.supplyBuff = activeSupplyChain(S, this.id, false);
    this.supplyEl = this.supplyBuff ? h('div', { class: 'gbonus on gsupply bento-tile', style: { '--c': '#49b882' }, title: this.supplyBuff.desc }, `🔗${this.supplyBuff.name} `, h('b', {}, `+${Math.round(this.supplyBuff.bonus * 100)}%`)) : null;
    this.coopEl = h('button', {
      type: 'button',
      class: 'gbonus on gcoop-pill bento-tile' + (this.coop ? ' active' : ''),
      style: { '--c': '#ff7da5' },
      title: '本局模式（在开店前的店铺面板切换）',
      // 局内只显示当前模式，避免营业中误触切换；双人/AI 的选择在开店前的店铺面板里
      onclick: () => { audio.sfx('error'); ui.toast('本局模式在开店前的店铺面板里切换', { dedupeKey: 'coop-pill-readonly' }); },
    }, this.coop ? '🤝双人同乐 ' : '🐾搭档协力 ', h('b', {}, this.coop ? 'P1+P2' : 'AI辅助'));
    this.syncCoopMode();
    // 大喵应援主动技能按钮
    this.momoSkillFill = h('i');
    this.momoSkillText = h('span', {}, '大喵 0%');

    // 生成按钮
    this.momoSkillBtn = h('button', {
      type: 'button',
      class: 'gmomo-skill bento-tile',
      title: `${MOMO_HINTS[this.id]}；攒满后按 G 键${this.momoSkillKey === 'Space' ? '（或空格）' : ''}或点击`,
      onclick: (e) => {
        // Some WebViews emit a delayed compatibility click after touch pointerup.
        if (e?.detail && performance.now() - (this._momoTouchAt ?? -Infinity) < 700) return;
        this.triggerMomoSkill();
      },
    }, this.momoSkillFill, h('b', {}, '🐾'),
    h('small', { class: 'game-key-caption', 'aria-hidden': 'true' }, MOMO_ACTIONS[this.id] || '应援'), this.momoSkillText);
    this.on(this.momoSkillBtn, 'pointerdown', (e) => {
      if (e.pointerType !== 'touch') this._momoTouchAt = -Infinity;
    });
    this.on(this.momoSkillBtn, 'pointerup', (e) => {
      if (e.pointerType !== 'touch' || !this.momoSkillBtn.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
      if (this.triggerMomoSkill()) {
        this._momoTouchAt = performance.now();
        e.preventDefault();
      }
    });
    this.syncMomoSkill();
    const theme = this.shiftTheme;
    if (this.localLevel && !this.net && !this.isCamp && this.stageTrialStatus) this.stageFocus = new ShopFocus(this);
    const styleTip = bn.n ? `身上有 ${bn.n} 件${sn}服饰 · 每件 +6%${bn.n < 5 ? '，还能更高' : '，已拉满'}` : `还没穿${sn}风格的服饰 · 每件能多赚 6%，最多 +30%`;
    this.bonusIntro = h('div', { class: 'gbonus-intro bento-row-card' + (bn.n ? ' on' : ''), style: { '--c': bn.style.color } },
      h('span', {}, theme ? `${theme.name} · ${theme.note}` : `本店偏爱「${sn}」风格 · 工坊熟练 Lv.${this.masteryLv}`),
      h('b', {}, theme?.goal || `穿搭加成 +${bn.pct}%`),
      h('em', {}, theme ? '达成目标并获得至少 1 星即可盖章' : styleTip));
    if (!this.endless) {
      this.goalStarsEl = h('span', { class: 'ggoal-stars' }, '☆☆☆');
      this.goalLabelEl = h('span', { class: 'ggoal-lbl' }, ' 1★目标 ');
      // 裁缝铺等要等选完曲目才算出星级门槛（构造时是 0）：未算出前显示「…」，别让玩家看到「目标 0」
      this.goalNumEl = h('b', {}, this.starAt[0] > 0 ? fmt(this.starAt[0]) : '…');
      this.goalEl = h('div', { class: 'ggoal bento-tile' }, this.goalStarsEl, this.goalLabelEl, this.goalNumEl);
    }
    const toggleHudInfo = () => {
      audio.sfx('click');
      const open = this.hudEl.classList.toggle('info-open');
      this.coinPillEl?.setAttribute('aria-expanded', String(open));
    };
    this.coinPillEl = h('div', {
      class: 'pill coin bento-tile',
      role: 'button',
      tabindex: '0',
      'aria-expanded': 'false',
      'aria-label': '当前得分，点击展开或收起店铺加成明细',
      onclick: toggleHudInfo,
      onkeydown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleHudInfo();
        }
      },
    }, this.scoreEl,h('small',{},'分'));
    this.hudEl = h('div', { class: 'ghud', 'data-workshop': this.id, ...(theme && { 'data-shift-theme': theme.id }) },
      // 手机上明细默认收起，点营业额展开（见 ui-polish.css）
      h('div', { class: 'gcombo' }, this.coinPillEl, this.comboEl, this.rushEl, this.duoEl, this.momoSkillBtn, this.coopEl, this.bonusEl, this.masteryEl, this.fortuneEl, this.supplyEl, this.eggEl),
      h('div', { class: 'gtop' }, h('div', { class: 'name', style: { '--c': this.shop.color } }, this.endless ? `${this.shop.name} · 无尽` : `${theme?.name || this.shop.name} · 第 ${this.stage} 关`),
        this.timerEl, this.endless ? this.shiftStatus : this.goalEl, this.stageFocus?.el),
      gameQuitButton({ label: '暂停', ariaLabel: '暂停 / 提前打烊', title: '暂停 / 提前打烊（Esc）', onClick: () => { audio.sfx('click'); this.confirmQuit(); } }),
      ...extra, this.bonusIntro, this.countEl);
    ui.root.append(this.hudEl);
    // 鼠标/触屏点过 HUD 按钮后把焦点还给游戏：局内热键（空格出炉、回车上菜等）在守卫里让位给
    // 聚焦按钮，焦点滞留会让这些键被按钮吃掉（Tab 键盘导航不经过 click，不受影响；弹窗内焦点不动）。
    this.on(this.hudEl, 'click', (event) => {
      if (!event.detail && event.target?.closest?.('[data-fl-priority]')) return;
      const el = document.activeElement;
      if (el?.blur && el !== document.body && this.hudEl.contains(el)) el.blur();
    });

    // 双人同乐：记录最近一次按键属于 P1 还是 P2（方向键/Enter 为 P2），默契连击靠它判断“谁完成了这一单”
    this.on(window, 'keydown', (e) => {
      if (!this.coop || e.repeat || e.isComposing || ui.modals > 0 || e.target?.closest?.('input,textarea,select,[contenteditable="true"],.veil,.modal,.ig-chat-drawer,[data-ig-chat-drawer]')) return;
      if (/^(Arrow(Left|Right|Up|Down)|Enter|NumpadEnter)$/.test(e.code)) this.duo.actor = 'p2';
      else if (/^(Key[A-Z]|Digit[0-9]|Space|Shift(Left|Right))$/.test(e.code)) this.duo.actor = 'p1';
      else return;
      this.duo.actorAt = this.elapsed || 0;
    }, true);
    this.on(window, 'keydown', (e) => {
      const key = this.momoSkillKey || 'KeyG'; // 默认 G，谁设了就用谁的
      if (e.defaultPrevented || e.isComposing || ui.modals > 0 || e.target?.closest?.('input,textarea,select,[contenteditable="true"],.veil,.modal,.ig-chat-drawer,[data-ig-chat-drawer]')) return;
      if (!e.repeat && (e.code === key || e.code === 'KeyG') && this.playing) { // G 全店通用；裁缝铺额外保留空格
        e.preventDefault();
        this.triggerMomoSkill();
      } else if (!e.repeat && (e.code === 'Escape' || e.key === 'Escape') && this.playing && !this._quitAsk) {
        queueMicrotask(() => { if (!e.defaultPrevented && ui.modals === 0 && this.playing && !this._quitAsk) { audio.sfx('click'); this.confirmQuit(); } });
      }
    });

    const lh = this.game.liveHooks;
    lh && lh.onGameHUD && lh.onGameHUD(this);
  }
  // 提前打烊：先暂停并确认，误点可以取消继续营业
  async confirmQuit() {
    if (this.state !== 'play' || this._quitAsk) return false;
    this._quitAsk = true;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const wasPaused = this.paused;
    if (!wasPaused) this.pause();
    const focus = this.stageFocus;
    const note = this.practice ? '结束本次练习？练习不结算噗灵，也不盖章。' : '按当前营业额结算，确定吗？';
    const stamp = this.shiftStamp();
    let progress = '';
    if (stamp) progress = `${stamp.name} · ${stamp.progress}。${stamp.complete ? '本班已达成。' : ''}`;
    else if (focus && !this.practice) progress = `${focus.detail}（${focus.read(this)}/${focus.target}）。`;
    const extra = !this.practice && this.pauseDetails?.();
    const asking = ui.confirm('提前打烊', progress + (extra || '') + note, '确定打烊', { focusCancel: true });
    for (const b of document.querySelectorAll('.tut .btn')) if (b.textContent === '确定打烊') b.setAttribute('data-quit-ok', '');
    const ok = await asking;
    this._quitAsk = false;
    if (this.dead) return false;
    if (!wasPaused) this.resume(true);
    if (ok && this.state === 'play') { this.finish(); return true; }
    const quitBtn = this.hudEl?.querySelector('.gquit');
    if (prevFocus?.isConnected && !prevFocus.disabled) prevFocus.focus({ preventScroll: true });
    else if (quitBtn && !quitBtn.disabled) quitBtn.focus({ preventScroll: true });
    return false;
  }
  syncMomoSkill() {
    if (!this.momoSkillBtn) return;
    const pct = Math.min(100, Math.max(0, Math.floor(this.momoEnergy || 0)));
    const ready = pct >= 100;
    const usable = ready && this.playing && !this._momoCasting && typeof this.onMomoSkill === 'function' && this.canMomoSkill();
    const touchUi = Boolean(this.touchMode || app.mobile || globalThis.matchMedia?.('(pointer: coarse)')?.matches);
    const keyLabel = 'G'; // 全店统一 G（裁缝铺空格仍可用）
    const keySuffix = touchUi ? '' : ` (${keyLabel})`;
    const display = `${pct}:${!!this.playing}:${!!usable}:${keySuffix}`;
    if (this._momoDisplay === display) return;
    this._momoDisplay = display;
    this.momoSkillFill.style.transform = `scaleX(${pct / 100})`;
    this.momoSkillBtn.classList.toggle('ready', ready);
    this.momoSkillBtn.disabled = !ready || !usable;
    if (this.momoSkillBtn.disabled && document.activeElement === this.momoSkillBtn) {
      const fallback = ui.modals === 0 ? (this.hudEl?.querySelector?.('.gquit:not(:disabled)') || this.coinPillEl) : null;
      if (fallback?.focus) fallback.focus({ preventScroll: true });
      else this.momoSkillBtn.blur();
    }
    this.momoSkillBtn.title = touchUi ? `${MOMO_HINTS[this.id]}；攒满后点击施放` : `${MOMO_HINTS[this.id]}；攒满后按 ${keyLabel} 键或点击`;
    this.momoSkillText.textContent = ready ? (usable ? `大喵绝招${keySuffix}` : `等待时机${keySuffix}`) : `大喵 ${pct}%`;
    this.momoSkillBtn.setAttribute('aria-label', `大喵应援 ${pct}%：${MOMO_HINTS[this.id]}${ready && !usable ? '，等待可用时机' : ''}`);
  }
  canMomoSkill() { return false; }
  addMomoEnergy(delta) {
    // 绝招内的收取/自动缝制仍正常记分，但不能给自己再次充能。
    if (!this.playing || this._momoCasting || !Number.isFinite(delta) || delta <= 0) return;
    const wasReady = (this.momoEnergy || 0) >= 100;
    this.momoEnergy = Math.min(100, (this.momoEnergy || 0) + delta);
    this.syncMomoSkill();
    if (!wasReady && this.momoEnergy >= 100) {
      audio.sfx('pop', 5);
    }
  }
  triggerMomoSkill() {
    if (!this.playing || this._momoCasting || (this.momoEnergy || 0) < 100 || !this.canMomoSkill() || typeof this.onMomoSkill !== 'function') return false;
    this._momoCasting = true;
    let used;
    try { used = this.onMomoSkill() === true; }
    finally { this._momoCasting = false; }
    if (!used) { this.syncMomoSkill(); return false; }
    this.momoEnergy = 0;
    this.momoSkillsUsed = (this.momoSkillsUsed || 0) + 1;
    this.syncMomoSkill();
    audio.sfx('fanfare');
    if (this.momo?.root) {
      this.stopMomoCheer();
      const mp = new THREE.Vector3();
      this.momo.root.getWorldPosition(mp);
      fx.hearts(this.scene, mp.clone().add(new THREE.Vector3(0, 1.4, 0)), 6);
      fx.sparkle(this.scene, mp.clone().add(new THREE.Vector3(0, 1.0, 0)), 12, ['#ffd76a', '#ff9fbd', '#ffffff']);
      const y0 = this.momo.root.position.y;
      this._momoHomeY = y0;
      this._momoCheer = this.tween({ dur: 0.55, update: (k) => { if (this.momo?.root) this.momo.root.position.y = y0 + Math.sin(k * Math.PI) * 0.55; }, done: () => { if (this.momo?.root) this.momo.root.position.y = y0; this._momoCheer = null; } });
    }
    return true;
  }
  stopMomoCheer() {
    if (!this._momoCheer) return;
    this._momoCheer.stop();
    this.tweens.delete(this._momoCheer);
    this._momoCheer = null;
    if (this.momo?.root) this.momo.root.position.y = this._momoHomeY;
  }
  syncGoalProgress() {
    if (!this.goalEl || this.endless || !this.starAt?.length) return;
    if (!(this.starAt[0] > 0)) { if (this.goalNumEl) this.goalNumEl.textContent = '…'; return; }
    const s = this.starAt.filter((t) => this.score >= t).length;
    if (this.goalStarsEl) {
      this.goalStarsEl.textContent = '★'.repeat(s) + '☆'.repeat(Math.max(0, 3 - s));
    }
    if (s > (this._reachedStars || 0)) {
      this._reachedStars = s;
      if (this.playing) audio.sfx('good');
    }
    if (this.goalLabelEl && this.goalNumEl) {
      setText(this.goalLabelEl, s < 3 ? ` ${s + 1}★目标 ` : ' 完美达成 ');
      setText(this.goalNumEl, fmt(this.starAt[s] ?? this.score));
    }
    this.goalEl.classList.toggle('done', s >= 1);
    this.goalEl.classList.toggle('full', s >= 3);
  }
  addScore(n) {
    if (n > 0 && this.elapsed < (this.goldUntil || 0)) n *= 2;
    if (n > 0 && this.elapsed < (this.rushUntil || 0)) n *= 1.25;
    this.score = Math.max(0, this.score + Math.round(n));
    this.scoreEl.textContent = fmt(this.score);
    if (n > 0 && performance.now() - (this._scoreBuzzAt || 0) > 160) { this._scoreBuzzAt = performance.now(); buzz(10); }
    if (n > 0) this.addMomoEnergy(Math.min(20, Math.max(7, Math.round(n * 0.45))));
    this.syncGoalProgress();
    const pill = this.scoreEl.parentElement;
    pill.classList.remove('bump');
    void pill.offsetWidth;
    pill.classList.add('bump');
  }
  // 默契连击：双人同乐下，两位玩家先后完成订单（8 秒内换人）算一次接力；每 3 次接力额外奖励并弹提示。
  // 不会因同一人连续完成而中断，只在 8 秒无人得分后清零——合作要有成就感，不是互相扣分。
  duoSuccess() {
    if (!this.coop || !this.playing) return;
    const d = this.duo, now = this.elapsed || 0;
    if (!d.actor || now - d.actorAt > 1.6) return;
    if (now - d.lastAt > 8) d.chain = 0;
    if (d.last && d.last !== d.actor && now - d.lastAt <= 8) {
      d.chain++;
      d.max = Math.max(d.max, d.chain);
      stat('duo_relay', 1);
      if (d.chain % 3 === 0) {
        const bonus = 12 * (d.chain / 3);
        d.bonus += bonus; this.addScore(bonus);
        ui.toast(`🤝 默契接力 ×${d.chain}  +${bonus}`, { kind: 'quest', life: 1800 });
        if (this.nikki?.root) { const np = new THREE.Vector3(); this.nikki.root.getWorldPosition(np); fx.sparkle(this.scene, np.add(new THREE.Vector3(0, 1.6, 0)), 12, ['#ff9fbd', '#9fd8ff', '#ffffff']); }
        audio.sfx('tab');
      }
    }
    d.last = d.actor; d.lastAt = now;
    this.syncDuo();
  }
  syncDuo() {
    if (!this.duoEl) return;
    const on = this.coop && this.duo.chain > 0;
    this.duoEl.classList.toggle('hide', !on);
    if (on) { this.duoEl.textContent = `🤝 默契 ×${this.duo.chain}`; this.duoEl.classList.remove('pop'); void this.duoEl.offsetWidth; this.duoEl.classList.add('pop'); }
  }
  setCombo(n) {
    if (n === 0 && this.combo > 0 && this.comboGuard > 0) { this.comboGuard--; return; }
    if (n === 0 && this.combo > 0 && this.modifier?.id === 'combo') this.addScore(-10);
    if (n === 0) this.rushUntil = 0;
    const rose = n > this.combo;
    this.combo = n;
    this.maxCombo = Math.max(this.maxCombo || 0, n);
    if (rose) this.duoSuccess();
    // 连击达到 6 及之后每 6 连击触发 8 秒狂热时刻（Rush Time F2）
    if (n >= 6 && n % 6 === 0 && this.playing) {
      this.rushUntil = (this.elapsed || 0) + 8;
      if (this.rushEl) this.rushEl.classList.remove('hide');
      if (this.nikki?.root) {
        const np = new THREE.Vector3();
        this.nikki.root.getWorldPosition(np);
        fx.sparkle(this.scene, np.add(new THREE.Vector3(0, 1.5, 0)), 10, ['#ffd76a', '#ff9fbd', '#ffffff']);
      }
      buzz(15);
    } else if (n > 0 && n % 3 === 0) {
      buzz(8);
    }
    const inRush = this.elapsed < (this.rushUntil || 0);
    if (this.rushEl) this.rushEl.classList.toggle('hide', !inRush);
    if (this.hudEl) this.hudEl.classList.toggle('rush-on', inRush);
    this.comboEl.textContent = `连击 ×${n}`;
    this.comboEl.classList.toggle('zero', n < 2);
    this.comboEl.classList.remove('pop');
    void this.comboEl.offsetWidth;
    this.comboEl.classList.add('pop');
  }
  // 头顶气泡（x 为中线、bottom 为底边）横向让开两侧 HUD 列；没有重叠时原样返回。
  // 列外框每 0.5 秒才量一次，不让每个气泡每帧都强制排版。
  dodgeSideHud(x, bottom, w, hgt) {
    const now = performance.now();
    if (!this._sideHud || now - this._sideHud.at > 500) this._sideHud = { at: now, cols: measureSideHud(this.hudEl) };
    for (const c of this._sideHud.cols) {
      if (bottom - hgt > c.bottom || bottom < c.top) continue;
      x = c.left ? Math.max(x, c.right + w / 2 + 6) : Math.min(x, c.x - w / 2 - 6);
    }
    return x;
  }
  floatAt(v3, text, cls = 'coin') {
    const p = app.project(v3, this.camera);
    ui.float({ sx: p.x, sy: p.y, text, cls });
  }

  async countdown() {
    for (const t of ['3', '2', '1']) {
      if (!(await this.waitForAppResume())) return;
      this.countEl.replaceChildren(h('span', {}, t));
      audio.sfx('tick');
      await wait(0.75);
    }
    if (!(await this.waitForAppResume())) return;
    this.countEl.replaceChildren(h('span', { class: 'go' }, '开店啦!'));
    audio.sfx('go');
    this.state = 'play';
    this.syncMomoSkill();
    this.initCoach();
    this.onStart && this.onStart();
    this.bonusIntro.classList.add('out');
    await wait(0.8);
    if (!(await this.waitForAppResume())) return;
    this.countEl.replaceChildren();
    this.bonusIntro.remove();
  }
  choosePlan() {
    if (!this._planChoice) this._planChoice = this.confirmShift();
    return this._planChoice;
  }
  async confirmShift() {
    const choice = await chooseEndlessShift(this, ui);
    if (!choice || this.dead || app.view !== this) return false;
    this.plan = choice.plan;
    this.assist = choice.assist;
    const extra = this.plan.lives + assistEffect({ assist: this.assist.id }).bonusLives;
    this.lives = this.maxLives = Math.max(1, this.maxLives + extra);
    this.renderLives();
    return true;
  }
  // 进阶操作分步解锁（规则与各店表见 shared/shops.js SHOP_STAGE_TOOLS / stageToolState）
  applyStageTools() {
    const tools = SHOP_STAGE_TOOLS[this.id] || [];
    const { locked, intros } = stageToolState(tools, { stage: this.stage, cleared: S.shops[this.id]?.stage || 0, endless: this.endless });
    this.lockedTools = locked;
    // 内联隐藏：各店按钮的 display 来自多层皮肤样式，属性选择器压不过。
    for (const tool of tools) for (const el of this.hudEl?.querySelectorAll(tool.sel) || []) el.style.display = locked.has(tool.key) ? 'none' : '';
    // 在教学结束后的开场倒计时里看新操作，避免开玩时通知压住首排棋子或订单。
    this.bonusIntro?.querySelector('.gtool-lesson')?.remove();
    if (intros.length) this.bonusIntro?.append(h('small', { class: 'gtool-lesson' },
      ...intros.map(tool => h('strong', { 'data-new-tool': tool.key }, tool.intro))));
  }
  toolLocked(key) { return !!this.lockedTools?.has(key); }
  // 新手头 3 局第 1 关的局内「下一步」提示：各店只需提供 coachStep()（及可选 coachDoneCount()），做成 4 次自动收起。
  initCoach() {
    if (this.coachEl || typeof this.coachStep !== 'function') return;
    const plays = Math.max(S.stats?.[`play_${this.id}`] || 0, completedShifts(S, this.id));
    if (this.endless || this.coop || this.net || this.stage !== 1 || plays >= 3) return;
    this.coachEl = h('div', {
      class: 'gcoach hide', role: 'status', 'aria-live': 'polite',
      'data-game-coach': this.id, ...(this.id === 'cafe' ? { 'data-cafe-coach': '' } : {}),
    });
    this.hudEl?.append(this.coachEl);
  }
  updateCoach(dt) {
    if (!this.coachEl) return;
    this.coachT = (this.coachT || 0) - dt;
    if (this.coachT > 0) return;
    this.coachT = 0.2;
    const count = typeof this.coachDoneCount === 'function' ? this.coachDoneCount() : (this.served || 0);
    const done = count >= 4;
    const active = this.playing && !this.prepPending && !done;
    const step = active ? (this.coachStep() || { text: '', el: null }) : { text: done && this.playing && !this.coachBye ? '学会啦！接下来照这个节奏自己来～' : '', el: null };
    if (done && this.playing && !this.coachBye) {
      this.coachBye = true;
      setTimeout(() => { this.coachEl?.classList.add('hide'); }, 2600);
    }
    if (step.text && this.coachEl.textContent !== step.text) {
      this.coachEl.textContent = step.text;
      this.coachEl.classList.remove('hide');
    }
    if (!step.text && !this.coachBye) this.coachEl.classList.add('hide');
    if (this.coachTarget !== step.el) {
      this.coachTarget?.classList.remove('coach-target');
      step.el?.classList.add('coach-target');
      this.coachTarget = step.el || null;
    }
  }

  // 由 main 调用：进入场景后开始，返回 'again' | 'exit'
  run() {
    if (this._runPromise) return this._runPromise;
    this.applyStageTools();
    this._runPromise = new Promise((res) => {
      this.resolve = res;
      const valid = () => !this.dead && app.view === this;
      (async () => {
        // 第一次进这家店只放店铺引导；关卡/无尽的规则讲解留到下一局开局前，别让新手连看两段才摸到游戏
        const firstVisit = S.settings?.autoTutorials !== false && !(S.tut?.[this.id] || S.settings?.tutorialSeen?.[this.id]);
        for (const id of firstVisit ? [this.id] : [this.id, this.endless ? 'endless' : 'levels']) {
          await ui.tutorial(id, false, { valid });
          if (!valid()) { res('exit'); return; }
        }
        // 无尽营业：先定这一局怎么分工、谁打下手，再倒数
        if (this.endless && !await this.choosePlan()) { res('exit'); return; }
        if (!valid()) { res('exit'); return; }
        // “稍后再看”只跳过本次阅读，照常开局；离开场景则绝不启动旧倒数。
        this.countdown();
      })();
    });
    return this._runPromise;
  }
  onEnter() {
    ui.floats?.replaceChildren();
    this.momo?.setCloak?.(S.momoCloak);
    audio.startMusic(this.id);
  }
  onExit() {
    this.hudEl?.remove();
    ui.floats?.replaceChildren();
    if (this.dead) return;
    ui.tutorials?.cancelView(this);
    this.resume(true);
    this.dead = true;
    this.pendingResume = null;
    this.stopMomoCheer();
    this.resolve?.('exit');
    this.perkChoice?.cancel?.();
    this.cancelDrag?.();
    for (const tw of this.tweens) tw.stop();
    this.tweens.clear();
    this.abort.abort();
    fx.clearScene(this.scene);
    disposeSceneResources(this.scene);
    this.scene.clear();
    // 让 renderer 放开旧场景的渲染列表；共用的小镇资源保持有效。
    app.renderer?.renderLists?.dispose?.();
  }
  update(dt, time) {
    if (this.paused || this.dead) return;
    if (this.state === 'play' && this.endless && !this.prepPending) {
      this.elapsed += dt;
      const s = Math.floor(this.elapsed);
      const index = waveIndexAt(this.elapsed);
      if (index !== this._waveIndex) {
        this._waveIndex = index;
        // 音游和钓场没有客流压力，只展示所选班次。
        const wave = this.endlessWave || this.plan;
        setText(this.waveLabel, wave.name);
        this.waveLabel.title = wave.line;
      }
      if (this.perkAt) setText(this.perkClock, `强化 ${Math.max(0, Math.ceil(this.perkAt - this.elapsed))}s`);
      setText(this.timerNum, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    } else if (this.state === 'play' && !this.prepPending) {
      this.elapsed += dt;
      this.time -= dt;
      const k = Math.max(0, this.time / this.duration);
      this.timerFill.style.transform = `scaleX(${k})`;
      // 每帧只改有变化的文字：同值重写也会替换文本节点、触发排版，倒计时数字会细微抖动。
      setText(this.timerNum, Math.ceil(Math.max(0, this.time)));
      this.flowStage = flowStageAt(this.elapsed, this.duration);
      if (this.time <= 15 && this.time > 0 && this.duration >= 45 && this.elapsed >= 5 && !this._feverTriggered) {
        this._feverTriggered = true;
        this.isFeverRush = true;
        this.addMomoEnergy(25);
        this.timerEl.classList.add('fever');
      }
      this.timerEl.classList.toggle('low', this.time < 10);
      if (this.time < 10 && Math.ceil(this.time) !== this._lastBeep) { this._lastBeep = Math.ceil(this.time); if (this.time < 5) audio.sfx('tick'); }
      if (this.time <= 0) this.finish();
    }
    const inRush = this.elapsed < (this.rushUntil || 0) || !!this.isFeverRush;
    if (this.rushEl) {
      setText(this.rushEl, this.isFeverRush && !(this.elapsed < (this.rushUntil || 0)) ? '🔥 终局冲刺' : '🔥 狂热 ×1.25');
      this.rushEl.classList.toggle('hide', !inRush);
    }
    if (this.hudEl) this.hudEl.classList.toggle('rush-on', inRush);
    this.tick(dt, time);
    if (this.playing) this.stageFocus?.update(this);
    this.updateCoach(dt);
    this.syncMomoSkill();
    const lh = this.game.liveHooks;
    lh && lh.onGameTick && lh.onGameTick(this, dt);
  }
  tick() {}

  shiftStamp(plan, assist) {
    return this.endless ? shiftStamp(this, S.live?.endlessKeys, plan, assist) : null;
  }

  // 收藏与收入在同一轮存档里入账，退出结算动画也保留章册。
  recordEndlessShift(qualified, risk, helper) {
    const stamp = this.shiftStamp();
    const wave = this.endlessWave;
    const duration = `${Math.floor(this.elapsed / 60)}:${String(Math.floor(this.elapsed) % 60).padStart(2, '0')}`;
    const lines = [['坚持时间', duration], ['本局班次', `${this.plan.name} · ${this.plan.short}`], ['风险路线', risk.line]];
    lines.push([helper.income > 1 ? '大喵补货' : '本局帮手', helper.line]);
    if (wave) lines.push(['最后一段波次', `${wave.name}（${wave.line}）`]);
    const fail = planFailureTimeline(this.failLog);
    if (fail.count) lines.push(['失误时间线', fail.line]);
    if (stamp) lines.push(['班次印章', stampVerdict(stamp)]);
    if (!qualified) return { lines, stamp };

    const keeps = planKeepsakes({ shop: this.id, score: this.score, elapsed: this.elapsed });
    lines.push(['代表作', keeps.items.join('、')]);
    const collection = planCollection(S.live?.endlessKeys, { plan: this.plan.id, wave: wave?.id });
    if (stamp?.complete) collection.add[stamp.key] = 1;
    S.live ??= {};
    S.live.endlessKeys = { ...normalizeEndlessKeys(S.live.endlessKeys), ...collection.add };
    const book = stampBook(this.id, S.live.endlessKeys);
    lines.push(['玩法收藏', `本店 ${book.local} · 小镇 ${book.total}`]);
    return { lines, stamp };
  }

  async finish() {
    if (this.state === 'over' || this.paused || this.dead) return;
    this.state = 'over';
    this.stopMomoCheer();
    this.syncMomoSkill();
    const endedAt = Date.now(); // 每日订单按打烊日期归属，不随结算面板停留到次日
    this.onFinish && this.onFinish();
    audio.sfx('bell');
    const st = S.shops[this.id];
    // 低于一星也可能认真钓到一条小鱼。以得分判定是否营业，保留零分局的打烊记录和复盘。
    const qualified = this.score > 0;
    const bonus = this.bonus;
    const mult = shopMult(this.lv);
    // 彩蛋道具与跨店供应链：该店收入加成（不产出额外货币）
    const supplyApplied = qualified ? activeSupplyChain(S, this.id, true) || this.supplyBuff || null : null;
    const supplyBonus = supplyApplied ? (supplyApplied.bonus || 0) : 0;
    const setBonus = this.fx('bloom') + (this.shop.style === 'sweet' ? this.fx('far') : 0) + (this.masteryBonus || 0) + (this.fortuneBonus || 0) + supplyBonus + eggBonus(S, this.id);
    // 分工组合与风险路线只影响这一局；倍数不进存档
    const risk = this.endless && this.plan ? planRisk({ plan: this.plan.id, elapsed: this.elapsed, score: this.score }) : { mult: 1, route: 'level', line: '' };
    // 各店计分口径不同，按共享收敛表把单局打烊金币拉到同一量级（不影响星级与得分）。
    const payout = SHOP_PAYOUT[this.id] ?? 1;
    const helper = this.endless ? assistEffect({ assist: this.assist.id, perks: this.perks }) : null;
    const shiftIncome = this.endless ? this.plan.income * risk.mult * helper.income : 1;
    const total = Math.round(this.score * mult * (1 + bonus.pct / 100) * (1 + setBonus) * shiftIncome * payout);
    const stars = qualified ? this.starAt.filter((t) => this.score >= t).length : 0;
    const shift = this.shiftTheme && shopShiftResult(this.id, st, { variant: this.shiftTheme.id, count: this.shiftCount, stars });
    if (shift) st.variants = shift.variants;
    const review = this.localLevel && !this.isCamp && !this.practice && shopStageReview(this);
    if (review) st.lastReview = review;
    const record = total > st.best && completedShifts(S, this.id) > 0;
    st.best = Math.max(st.best, total);
    st.plays++;
    if (!qualified) {
      const key = emptyShiftKey(this.id);
      S.stats[key] = (S.stats[key] || 0) + 1;
    }
    // 关卡：拿到一星就算过关，第一次过关有额外奖金；无尽：记录最高营业额和坚持时间
    let firstBonus = 0, canNext = false;
    if (qualified && this.endless) {
      st.endBest = Math.max(st.endBest || 0, total);
      st.endTime = Math.max(st.endTime || 0, Math.floor(this.elapsed));
      S.stats.endless_best = Math.max(S.stats.endless_best || 0, total);
    } else if (stars >= 1) {
      stat('stage_clears'); // 每日过关订单允许重打，原 stages 仍只记录首次通关
      st.stars = st.stars || {};
      st.stars[this.stage] = Math.max(st.stars[this.stage] || 0, stars);
      if (this.stage > (st.stage || 0)) { st.stage = this.stage; firstBonus = 30 + this.stage * 20; stat('stages'); }
      canNext = this.stage < MAX_STAGE;
    }
    // 小游戏专属稀有掉落（F5）：二星以上或无尽坚持满60秒有概率掉落应季种子或有机花肥（大吉签提升掉率）
    let rareDrop = null;
    const dropChance = (stars >= 3 ? 0.55 : 0.3) + (this.rareDropBonus || 0);
    if (qualified && (stars >= 2 || (this.endless && this.elapsed >= 60)) && Math.random() < dropChance) {
      const drops = {
        cafe: () => { addFertilizer(S); return '有机花肥 ×1'; },
        bakery: () => { S.seeds.wheat = (S.seeds.wheat || 0) + 1; bus.emit('seed', S.seed); return '金穗小麦种子 ×1'; },
        flower: () => { S.seeds.moonflower = (S.seeds.moonflower || 0) + 1; bus.emit('seed', S.seed); return '月见花种子 ×1'; },
        tailor: () => { S.seeds.cotton = (S.seeds.cotton || 0) + 1; bus.emit('seed', S.seed); return '暖绒棉花种子 ×1'; },
        fish: () => { S.seeds.blueberry = (S.seeds.blueberry || 0) + 1; bus.emit('seed', S.seed); return '冰晶蓝莓种子 ×1'; },
        bistro: () => { S.seeds.strawberry = (S.seeds.strawberry || 0) + 1; bus.emit('seed', S.seed); return '奶油草莓种子 ×1'; },
      };
      rareDrop = (drops[this.id] || drops.cafe)();
    }
    // 跨店供应链传导（C1）：一星过关或无尽坚持满45秒，为下游工坊注入特供原料加成
    const nextSupply = qualified && (stars >= 1 || (this.endless && this.elapsed >= 45)) ? recordSupplyChain(S, this.id, Math.max(1, stars)) : null;
    // 各店特殊物品（套装制作材料）与彩蛋道具：只按本局星级/坚持时间掉落，跟收入一起落档
    const craft = qualified ? rollCraftDrops(S, { shop: this.id, stage: this.stage, stars, endless: this.endless, elapsed: this.elapsed }) : { drops: [] };
    // 打烊时就把收入、首次奖金和通关统计一起入账；结算面板只负责选择下一步。
    // state 已设为 over，重复 finish 或再次点击结算按钮都不会重复发奖。
    // 评审或送达奖励按承诺的固定金额发一次，不乘店铺倍率，也不抬高历史营业额。
    const service = qualified ? this.serviceAward : null;
    const receipt = this.endless ? this.recordEndlessShift(qualified, risk, helper) : null;
    const deposit = total + firstBonus + (service?.amount || 0);
    addCoins(deposit, 'game');
    bus.emit('played', { id: this.id, total, stars, mode: this.mode, stage: this.stage, elapsed: this.elapsed, endedAt, qualified });
    if (qualified) {
      stat('play_' + this.id);
      stat('plays');
    } else save();
    if (stars >= 3) { S.stats['star3_' + this.id] = 1; stat('star3'); }
    flushSave();
    const materials = craftDropLines(S, craft);
    await wait(0.9);
    if (this.dead) return;
    this.hudEl.style.opacity = 0;
    this.hudEl.style.transition = 'opacity .3s';
    const titles = this.endless ? ['热身而已', '撑住了一阵', '越战越勇！', '无尽之王！'] : ['差一点就过关了', '过关！', '漂亮的一关！', '完美过关！'];
    if (!this.endless && this.score < this.starAt[0] * 0.6) titles[0] = '再试一次吧';
    const lines = this.resultLines().map(([label,value])=>[label==='营业额'?'本局得分':label,value]);
    lines.push(['每 100 分基础收入',fmt(Math.round(payout*100))+' 噗灵'],['含加成收入',fmt(total)+' 噗灵']);
    if (this.coop && this.duo.max > 0) lines.push(['最长默契接力', `×${this.duo.max}${this.duo.bonus ? ` · 奖励 +${this.duo.bonus}` : ''}`]);
    if (receipt) lines.push(...receipt.lines);
    else {
      lines.unshift([`第 ${this.stage} 关目标`, `${fmt(this.starAt[0])}`]);
      if (shift) lines.unshift(shift.line);
      if (stars < 3 && this.starAt[stars] > this.score) {
        lines.push([`距 ${stars + 1} 星还差`, `${fmt(this.starAt[stars] - this.score)} 分`]);
      }
    }
    if (!qualified) lines.unshift(['营业提示', '得分后打烊才计入任务和熟练度，无需达到一星。']);
    if (this.masteryLv > 1) lines.push([`工坊熟练 Lv.${this.masteryLv}`, `+${Math.round(this.masteryBonus * 100)}%`]);
    if (this.fortuneBonus > 0) lines.push([`今日吉签 (${this.fortuneLv})`, `+${Math.round(this.fortuneBonus * 100)}%`]);
    if (supplyApplied) lines.push([`供应链加成 (${supplyApplied.name})`, `+${Math.round(supplyBonus * 100)}%`]);
    if (nextSupply) lines.push(['跨店供应链产出', `${nextSupply.name} → 下局${SHOPS[nextSupply.to]?.name || (nextSupply.to === 'dye' ? '奇想染坊' : nextSupply.to)} +${Math.round(nextSupply.bonus * 100)}%`]);
    if (service) lines.push([service.label, '+' + service.amount]);
    if (firstBonus) lines.push(['首次过关奖金', '+' + firstBonus]);
    if (rareDrop) lines.push(['工坊惊喜掉落', rareDrop]);
    lines.push(...materials);
    if (craft.egg) lines.push(['🎉彩蛋道具', `${craft.egg.icon}${craft.egg.name} · 本店收入永久 +3%`]);
    if (hasEgg(S, this.id) && !craft.egg) lines.push([`${eggFor(this.id).icon}${eggFor(this.id).name}`, '+3%']);
    const comment = closingWords(this, stars, receipt);
    lines.push(['💬 街坊点评', comment]);
    const extraActions = this.resultActions?.(stars) || [];
    const choice = await ui.resultPanel({
      extraActions,
      title: titles[stars], shopId: this.id, stage: this.stage, shift: shift?.line,
      stars, record, lv: this.lv, mult, bonus, total: deposit, lines,
      ribbon: this.endless ? '无尽模式' : `第 ${this.stage} 关`, next: canNext,
    });
    const followUp = extraActions.find(a => a.id === choice);
    if (followUp?.playOpts && !this.dead) this.game.playOpts = followUp.playOpts;
    this.resolve(followUp?.playOpts ? 'again' : choice);
  }
  resultLines() {
    return [['本局得分', fmt(this.score)], ['最高连击', '×' + (this.maxCombo || 0)]];
  }
}
