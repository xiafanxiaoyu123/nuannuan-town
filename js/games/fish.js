// 悠然钓场 v4.1 纯正《黄金矿工（Gold Miner）》玩法主类
// 核心循环：船头金爪钟摆瞄准（swing）→ 直线高速射入水下（shoot）→ 按真实重量拉回猎物与秘宝（haul）
import { THREE } from '../core/kit.js';
import { FISH } from '../shared/fish-catalog.js';
import { festivalAt } from '../live/effects.js';
import { MiniGame } from './common.js';
import { S, stat, bus, save, flushSave } from '../core/state.js';
import { keepCatch } from '../core/aquarium-actions.js';
import { canSendFish, keptFish } from '../shared/aquarium.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { clamp, fmt, h } from '../core/util.js';
import { fishIco } from '../core/icons.js';
import { applyLifeDiscovery } from '../shared/life-discoveries.js';
import { residentLife } from '../live/residents.js';
import { deckCareBonus } from '../shared/shop-room-protocol.js';
import { ui } from '../ui/ui.js';
import { FISH_BY_ID, MINER_SPOTS, MINER_PREP_TOOLS, MINER_BOBBERS, MINER_SPECIES, createMinerState, spawnSpecTarget, launchMinerHook, stepMiner, useDynamiteCut, gatherHighValueFishToCenter, harvestCrabPot, refillTideIfNeeded, evalMinerQuality, rollMinerAberration, astralFishingActive } from '../shared/fish-miner.js';
import { STAGE_WATER_Y, minerNormToWorld, buildFishBayScene, syncFishBayScene, mountFishMinerHUD, syncFishMinerHUD } from './fish-scene-helpers.js';

const SHOP_SHEARS_COOLDOWN = 12;
export const FISH_SPOTS = MINER_SPOTS;
export const FISH_TOOLS = MINER_PREP_TOOLS;
export const FISH_CHALLENGES = Object.freeze([
  Object.freeze({ id: 'variety', name: '连续抓上三条不同鱼', short: '三条不同鱼', need: 3 }),
  Object.freeze({ id: 'perfect', name: '连续三次顺畅拉回', short: '三次顺畅', need: 3 }),
  Object.freeze({ id: 'treasure', name: '一局捞起两次秘宝或星钻', short: '两次秘宝', need: 2 }),
]);

// 12 关悠然钓场手工海湾关卡导演表（保留长度 12 契约）
export const FISH_STAGE_DIRECTORS = Object.freeze([
  Object.freeze({ stage: 1, title: '珊瑚浅滩初爪', trialKind: 'caught', trialGoal: 2, trialLabel: '抓上 2 条真鱼', bonus: 15 }),
  Object.freeze({ stage: 2, title: '果断神钩特训', trialKind: 'quick', trialGoal: 1, trialLabel: '果断抛钩命中 1 次', bonus: 18 }),
  Object.freeze({ stage: 3, title: '清透浅湾顺拉', trialKind: 'perfect', trialGoal: 2, trialLabel: '顺畅拉回 2 条鱼', bonus: 20 }),
  Object.freeze({ stage: 4, title: '鼓气河豚博弈', trialKind: 'caught', trialGoal: 3, trialLabel: '抓上 3 条真鱼', bonus: 22 }),
  Object.freeze({ stage: 5, title: '珍珠秘匣寻宝', trialKind: 'treasure', trialGoal: 1, trialLabel: '捞起秘宝或星钻 1 次', bonus: 24 }),
  Object.freeze({ stage: 6, title: '潮汐涌浪丰收', trialKind: 'caught', trialGoal: 3, trialLabel: '抓上 3 条真鱼', bonus: 25 }),
  Object.freeze({ stage: 7, title: '彩纹急游预判', trialKind: 'perfect', trialGoal: 2, trialLabel: '顺畅拉回 2 条鱼', bonus: 26 }),
  Object.freeze({ stage: 8, title: '深渊提灯探秘', trialKind: 'caught', trialGoal: 4, trialLabel: '抓上 4 条真鱼', bonus: 28 }),
  Object.freeze({ stage: 9, title: '深海星钻狙击', trialKind: 'treasure', trialGoal: 1, trialLabel: '捞起秘宝或星钻 1 次', bonus: 30 }),
  Object.freeze({ stage: 10, title: '金鳞重宝打捞', trialKind: 'treasure', trialGoal: 2, trialLabel: '捞起秘宝或星钻 2 次', bonus: 32 }),
  Object.freeze({ stage: 11, title: '黄金大潮满载', trialKind: 'perfect', trialGoal: 3, trialLabel: '顺畅拉回 3 条鱼', bonus: 35 }),
  Object.freeze({ stage: 12, title: '传说海湾鱼王', trialKind: 'caught', trialGoal: 4, trialLabel: '抓上 4 条真鱼', bonus: 40 }),
]);

export function fishStageDirector(stage = 1) {
  const idx = Math.max(0, Math.min(FISH_STAGE_DIRECTORS.length - 1, (Number(stage) || 1) - 1));
  return FISH_STAGE_DIRECTORS[idx];
}

const LENGTH_BASE = Object.freeze({
  silver: 9.4, whisker: 23.5, puffer: 15.2, blue: 20.6, koi: 34.2, stripe: 17.8,
  lantern: 21.4, gold: 28.6, moon: 46.5, f_sakura: 26.4, f_summer: 21.8, f_harvest: 19.6, f_snow: 18.4,
});

export function fishLengthCm(fishId, seq = 0) {
  const base = LENGTH_BASE[fishId] ?? 20;
  const hash = String(fishId).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 19;
  const wobble = ((Math.floor(Math.abs(Number(seq) || 0)) * 2654435761) >>> 0) % 17;
  return Math.round(base * 10 + hash + wobble) / 10;
}

export function dailyChallenge(day) {
  const i = ((Math.floor(Number(day) || 0) % FISH_CHALLENGES.length) + FISH_CHALLENGES.length) % FISH_CHALLENGES.length;
  return FISH_CHALLENGES[i];
}

export function challengeStep(progress, challengeId, outcome = {}) {
  const p = { chain: [...(progress?.chain || [])], streak: Number(progress?.streak) || 0, treasure: Number(progress?.treasure) || 0 };
  const ok = outcome?.ok === true;
  if (challengeId === 'variety') {
    if (!ok || !outcome.fishId) p.chain = [];
    else if (p.chain.includes(outcome.fishId)) p.chain = [outcome.fishId];
    else p.chain.push(outcome.fishId);
  } else if (challengeId === 'perfect') {
    p.streak = ok && outcome.perfect ? p.streak + 1 : 0;
  } else if (challengeId === 'treasure' && ok && outcome.treasure) {
    p.treasure += 1;
  }
  const def = FISH_CHALLENGES.find((c) => c.id === challengeId) || FISH_CHALLENGES[0];
  const reached = challengeId === 'variety' ? p.chain.length >= def.need
    : challengeId === 'perfect' ? p.streak >= def.need : p.treasure >= def.need;
  return { progress: p, done: Boolean(progress?.done) || reached };
}

const RULE_TEMPO = Object.freeze({ storm: 1.35, calm: 0.7 });
function ruleMul(id) { return id === 'storm' ? 1.5 : id === 'golden_tide' ? 1.35 : 1; }
// 确认时既核对保留位本身，也核对玩家看到的内容。旧档里没有品质字段。
function keepFingerprint(record) {
  return record ? JSON.stringify([record.fishId, record.lengthCm, record.mode, record.spot, record.day]) : '';
}
const BOBBER_CYCLE = ['trap_bobber', 'treasure_bobber', 'sonar_bobber'];
const lastFishPrep = { spot: MINER_SPOTS[0].id, tool: MINER_PREP_TOOLS[0].id };

export class FishGame extends MiniGame {
  constructor(game) {
    super(game, 'fish', { fov:45, duration:70, post:{ tilt:2, bloom:0.25 } });
    this.refAspect = 1.6;
    this.director = fishStageDirector(this.stage || 1);
    this.lifeSource = S;

    // 与无尽强化（bigbar / lure）直接对齐的核心属性
    this.baseBarH = 0.38 + this.lv * 0.02;
    this.barH = this.baseBarH * (1 + this.fx('water'));
    this.lure = 0;

    this.spot = MINER_SPOTS.find((s) => s.id === lastFishPrep.spot) || MINER_SPOTS[0];
    this.prepTool = MINER_PREP_TOOLS.find((t) => t.id === lastFishPrep.tool) || MINER_PREP_TOOLS[0];
    this.prep = { spot: this.spot.id, tool: this.prepTool.id };
    this.prepOpen = false;
    this.challenge = dailyChallenge(S.gday || 0);
    this.challengeProgress = { chain: [], streak: 0, treasure: 0, done: false };

    this.tackle = { scissors: 2, reelBoost: 1, clover: false, bobber: 'trap_bobber' };
    this.miner = this.prepareBay();
    this.phase = this.miner.state;

    this.caught = 0; this.perfects = 0; this.quickHooks = 0;
    this.recoveredCatches = 0; this.treasureCatches = 0;
    this.crabHarvests = 0; this.aberrationsCaught = 0;
    this.sonarCount = 0; this.anchorPulls = 0; this.tensionVents = 0;
    this.anchorCd = 0; this.sonarCast = false;
    this.partnerMode = 'sonar'; this.aiAct = '';
    this.momoTurboT = 0; this.momoCastAssisted = false; this.coopBoostT = 0;
    this.rowHoldDir = 0; this.rowPulseDir = 0; this.rowPulseT = 0;
    this.rowKeys = { left: false, right: false };
    this.nikkiCheerT = 0;

    this.lengthSeq = 0; this.bestFish = null; this.bestLength = null;
    this.lastCatch = null; this.keep = null; this.replaceIntent = null;
    this.reelSequence = 0; this.observation = null; this.observeHoldT = 0;

    // 双机联机房主端状态
    const net = game.playOpts?.net;
    this.net = net && net.role === 'host' && net.active && net.shop === 'fish' && net.state?.host?.phase !== 'over' ? net : null;
    if (this.net) {
      this.coop = true; this.deckJobs = []; this.deckDone = [];
      this.deckSerial = 0; this.netPacks = 0; this.netBonus = 0; this.seenAssist = new Set();
    }

    this.bay3D = buildFishBayScene(this);
    mountFishMinerHUD(this);
    this.offLifeState = bus.on('stateReplaced', () => { if (S !== this.lifeSource) this.onExit(); });

    if (this.net) {
      this.coopEl?.remove();
      this.net.setHandler((e) => this.onNet(e));
      this.publishNet();
    }
  }

  get prepPending() { return Boolean(this.prepOpen); }

  canFishInput() {
    return this.playing && S === this.lifeSource && app.view === this && !app.suspended && !app.orientationBlocked;
  }

  // ——— 双机联机（房主金爪抓鱼 → 船夫 P2 五步处理台） ———
  netHostState() {
    return {
      phase: this.state === 'over' ? 'over' : this.state === 'play' ? 'play' : 'lobby',
      time: Math.max(0, Math.min(600, this.time || 0)),
      ribbon: 0,
      shearsCd: Math.max(0, Math.min(60, this.anchorCd || 0)),
      score: Math.max(0, Math.round(this.score)),
      jobs: (this.deckJobs || []).slice(0, 3).map((j) => ({ id: j.id, fish: j.fish, king: Boolean(j.king), len: j.len, who: '' })),
      done: (this.deckDone || []).slice(-16),
      summary: null,
    };
  }

  publishNet() { if (this.net) this.net.publish(this.netHostState()); }

  queueDeck(f, earn, lengthCm) {
    if (!this.net || !f?.id) return;
    if (this.deckJobs.length >= 3) {
      this.tipText('船甲板暂满：这条鱼直接入舱计分');
      return;
    }
    this.deckJobs.push({ id: `f${++this.deckSerial}`, fish: f.id, king: Boolean(f.king), len: lengthCm, who: '', earn });
    this.publishNet();
  }

  onNet(e) {
    if (e.type === 'closed') {
      if (this.net) {
        ui.toast('船夫联机已断开，切回 AI 副手协作', { kind: 'warn' });
        this.net = null;
        this.coop = false;
        this.deckJobs = [];
      }
      return;
    }
    const s = e.state;
    if (this.state !== 'play' || !s) return;
    for (const r of s.results || []) {
      const k = this.deckJobs.findIndex((j) => j.id === r.id);
      if (k < 0 || this.deckDone.includes(r.id)) continue;
      const job = this.deckJobs.splice(k, 1)[0];
      this.deckDone.push(job.id);
      const bonus = Math.round((job.earn || 30) * deckCareBonus(r, job.fish, job.king, { synergy: this.netPacks >= 1, streak: this.netPacks }));
      if (bonus > 0) this.addScore(bonus);
      this.netPacks += 1;
      this.netBonus += bonus;
      this.tipText(`🚤 船夫处理好${job.king ? '鱼王' : '渔获'}：追加 +${bonus}`);
    }
    for (const a of s.actions || []) {
      if (this.seenAssist.has(a.seq)) continue;
      this.seenAssist.add(a.seq);
      this.triggerPartnerFishAssist();
    }
    this.publishNet();
  }

  // ——— 开局准备面板 ———
  onStart() {
    if (this.net) {
      this.prepOpen = false;
      this.prepEl?.classList.add('hide');
      syncFishMinerHUD(this);
      return;
    }
    // 整局第一次打工（main.openShop 快速开局）用默认海湾与金爪直接开钓，第二局起照常选择。
    if (this.game.playOpts?.quickFirstShift) { this.finishPrep(true); return; }
    this.openPrep();
  }

  openPrep() {
    this.prep = { spot: this.spot.id, tool: this.prepTool.id };
    this.prepOpen = true;
    this.syncPrepChoices();
    this.prepEl?.classList.remove('hide');
    syncFishMinerHUD(this);
  }

  syncPrepChoices() {
    for (const btn of [...this.spotBtns, ...this.toolBtns]) {
      const selected = btn.dataset.fishSpot === this.spot.id || btn.dataset.fishTool === this.prepTool.id;
      btn.classList.toggle('on', selected);
      btn.setAttribute('aria-pressed', String(selected));
    }
  }

  prepareBay() {
    const stage = this.stage || 1;
    return createMinerState({
      stage, spotId: this.spot.id, tide: this.shiftTheme?.id,
      seasonKey: festivalAt()?.id || '', seed: (Number(S.gday) || 0) * 17 + stage,
      tempo: RULE_TEMPO[this.modifier?.id] || 1, extraTreasure: this.modifier?.id === 'treasure' ? 1 : 0,
    });
  }

  selectSpot(spotId) {
    if (!this.prepPending) return false;
    const found = MINER_SPOTS.find((s) => s.id === spotId);
    if (!found) return false;
    this.spot = found;
    lastFishPrep.spot = found.id;
    if (this.prep) this.prep.spot = found.id;
    this.miner = this.prepareBay();
    this.phase = this.miner.state;
    this.syncPrepChoices();
    audio.sfx('click');
    syncFishMinerHUD(this);
    return true;
  }

  selectPrepTool(toolId) {
    if (!this.prepPending) return false;
    const found = MINER_PREP_TOOLS.find((t) => t.id === toolId);
    if (!found) return false;
    this.prepTool = found;
    lastFishPrep.tool = found.id;
    if (this.prep) this.prep.tool = found.id;
    this.syncPrepChoices();
    audio.sfx('click');
    syncFishMinerHUD(this);
    return true;
  }

  finishPrep(force = false) {
    if (!force && this.prepOpen && (!this.prep?.spot || !this.prep?.tool)) return false;
    if (!this.prep?.spot) this.prep = { ...this.prep, spot: this.spot.id };
    if (!this.prep?.tool) this.prep = { ...this.prep, tool: this.prepTool.id };
    this.prepOpen = false;
    this.prepEl?.classList.add('hide');
    audio.sfx('good');
    this.tipText('点水面或按空格出钩');
    syncFishMinerHUD(this);
    return true;
  }

  beginFishing(force = false) { return this.finishPrep(force); }

  // ——— 无尽强化 pickFish 契约（lure > 0 必出 >=44 高价大鱼并递减） ———
  pickFish() {
    const fest = this.miner.seasonKey;
    let fishes = FISH.filter((f) => !f.fest || f.fest === fest);
    if (this.lure > 0) {
      this.lure -= 1;
      const rare = fishes.filter((f) => f.price >= 44);
      if (rare.length) fishes = rare;
    }
    const pool = fishes.map((f) => ({ f, w: f.w * (1 + (f.price > 30 ? this.lv * 0.2 : 0)) }));
    let r = Math.random() * pool.reduce((s, p) => s + p.w, 0);
    for (const p of pool) {
      r -= p.w;
      if (r <= 0) return p.f;
    }
    return fishes[0] || FISH[0];
  }

  minerGear() {
    const obsInfo = this.observation?.token ? residentLife.fishingObservationState(this.observation.token) : null;
    const keyDir = (this.rowKeys?.right ? 1 : 0) - (this.rowKeys?.left ? 1 : 0);
    const rowInput = keyDir || this.rowHoldDir || (this.rowPulseT > 0 ? this.rowPulseDir : 0);
    return {
      barH: this.barH, baseBarH: this.baseBarH, swingMult: this.endless ? 1 + ((this.miner.tempo || 1) - 1) * 0.3 : 1, bobber: this.tackle.bobber,
      prepClawMult: this.prepTool?.clawMult || 1, toolMult: this.prepTool?.toolMult || 1,
      reelBoost: this.tackle.reelBoost || 1, momoTurbo: this.momoTurboT, coopBoost: this.coopBoostT,
      observationActive: Boolean(obsInfo),
      rowInput,
      autoRow: !this.coop && !this.net && this.partnerMode === 'row' && rowInput === 0,
    };
  }

  rowBoat(dir, pulseSec = 0.46) {
    if (!this.canFishInput() || this.prepPending) return false;
    const d = Math.sign(Number(dir) || 0);
    if (!d) { this.rowHoldDir = 0; return false; }
    this.rowPulseDir = d;
    this.rowPulseT = Math.max(this.rowPulseT || 0, pulseSec);
    if (this.miner?.state !== 'swing') {
      this.tipText('🚣 收回金爪后船夫立即挥桨移船！');
      return false;
    }
    audio.sfx('water');
    syncFishMinerHUD(this);
    return true;
  }

  tipText(text, highlight = false) {
    if (!this.tipEl) return;
    if (this.tipEl.textContent !== text) { this.tipShown = 3.2; this.tipEl.classList.remove('rest'); }
    this.tipEl.textContent = text;
    this.tipEl.classList.toggle('bite', Boolean(highlight));
  }

  // ——— 石头鱼讯观察契约（真鱼上钩开启，精确 9 键结算） ———
  beginCastObservation(quickHook = false) {
    this.cancelObservation();
    const token = residentLife.beginFishingObservation(this.lifeSource);
    const info = token ? residentLife.fishingObservationState(token) : null;
    if (!token || !info) return null;
    this.observation = {
      id: ++this.reelSequence, token, focus: info.focus, title: info.title || '石头鱼讯见闻',
      quickHook: Boolean(quickHook), treasureSeen: false, decision: 'none',
      momoAssisted: Boolean(this.momoCastAssisted), settled: false,
    };
    return this.observation;
  }

  cancelObservation() {
    if (this.observation?.token && !this.observation.settled) {
      residentLife.cancelFishingObservation(this.observation.token);
    }
    this.observation = null;
    this.observeHoldT = 0;
    this.observeEl?.classList.add('hide');
  }

  openObservationTreasurePrompt(grabbed) {
    const obs = this.observation;
    if (!obs || obs.settled || !residentLife.fishingObservationState(obs.token)) return;
    obs.treasureSeen = true;
    obs.decision = 'none';
    this.observeHoldT = 2.4;
    if (this.observeTitleEl) this.observeTitleEl.textContent = `💎 ${obs.title || '石头鱼讯'} · 发现海底秘宝箱`;
    if (this.observeStatusEl) {
      this.observeStatusEl.textContent = `金爪正拉回 ${grabbed.name}，沿途发现发光珍珠秘宝箱！要专心保鱼还是顺带捞宝？`;
    }
    this.observeActionsEl?.classList.remove('hide');
    this.observeEl?.classList.remove('hide');
    audio.sfx('pop', 2);
  }

  chooseObservationDecision(decision) {
    if (!['skip', 'try'].includes(decision) || !this.canFishInput()) return false;
    const obs = this.observation;
    if (!obs || obs.settled || !obs.treasureSeen || obs.decision !== 'none') return false;
    obs.decision = decision;
    if (this.miner) this.miner.sideChestMode = decision;
    this.observeHoldT = 0;
    this.observeEl?.classList.add('hide');
    audio.sfx('click');
    this.tipText(decision === 'try' ? '🧰 已挂上副钩顺带捞起秘宝箱！全力拉回船上！' : '🐟 已选择专心收鱼，轻装加速拉回！');
    syncFishMinerHUD(this);
    return true;
  }

  // ——— 黄金矿工核心操作：发射抓爪、右侧道具架、左侧蟹笼与搭档协力 ———
  launchHook(angleDeg) {
    if (!this.canFishInput() || this.prepPending || this.miner.state !== 'swing') return false;
    if (!this.keep && this.lastCatch) this.dismissKeepPrompt();
    if (this.lure > 0) {
      const bonusFish = this.pickFish();
      const aim = (Number.isFinite(angleDeg) ? angleDeg : this.miner.angle) * Math.PI / 180;
      const specKey = bonusFish.fest ? 'sakura' : bonusFish.id;
      this.miner.targets.push(spawnSpecTarget(specKey, {
        seasonalFishId: bonusFish.id,
        // 香饵把大鱼引到这一钩的正前方，瞄哪边都能碰上。
        x: clamp((this.miner.originX || 0) + Math.sin(aim) * 0.4, -0.84, 0.84), y: Math.max(0.2, Math.cos(aim) * 0.4),
        speed: 0, value: Math.max(48, bonusFish.price),
      }));
    }
    if (!launchMinerHook(this.miner, angleDeg)) return false;
    this.phase = this.miner.state;
    this.beginCastObservation(this.miner.quickCast);
    this.nikkiCheerT = 0.42;
    this.nikki?.setPose('cheer');
    audio.sfx('whoosh');
    syncFishMinerHUD(this);
    return true;
  }

  press() {
    if (!this.canFishInput() || this.prepPending) return false;
    if (this.miner.state === 'swing') return this.launchHook();
    if (this.miner.state === 'haul' && this.miner.grabbed?.kind === 'junk' && this.tackle.scissors > 0) {
      return this.useTackle('scissors');
    }
    return false;
  }

  useTackle(id) {
    if (!this.canFishInput() || this.prepPending) return false;
    if (id === 'scissors') {
      if (this.tackle.scissors <= 0) return false;
      const res = useDynamiteCut(this.miner);
      if (!res.ok) return false;
      this.tackle.scissors -= 1;
      this.phase = this.miner.state;
      if (res.mode === 'cut_haul') {
        this.cancelObservation();
        audio.sfx('pop', 3);
        this.tipText(`🧨 爆竹炸断了沉重${res.dropped.name}！金爪轻快秒收回！`);
      } else {
        audio.sfx('water');
        this.tipText('🧨 爆竹清场！海底水草已炸散、水母已惊走！');
      }
      syncFishMinerHUD(this);
      return true;
    }
    if (id === 'reel_boost') {
      if (this.tackle.reelBoost > 1) return false;
      this.tackle.reelBoost = 1.48;
      audio.sfx('good');
      this.tipText('⚡ 大力卷线已激活！拉回重鱼与宝箱速度提升 +48%！');
      syncFishMinerHUD(this);
      return true;
    }
    if (id === 'clover') {
      if (this.tackle.clover) return false;
      this.tackle.clover = true;
      audio.sfx('perfect');
      this.tipText('🍀 幸运四叶草生效！秘宝箱必出高倍星钻，渔获品质升星！');
      syncFishMinerHUD(this);
      return true;
    }
    return false;
  }

  buyTackle(id) { return this.useTackle(id); }

  equipBobber(id) {
    if (!MINER_BOBBERS[id]) return false;
    this.tackle.bobber = id;
    audio.sfx('click');
    const b = MINER_BOBBERS[id];
    this.tipText(`${b.icon} 已切换【${b.name}】：${b.desc}`);
    syncFishMinerHUD(this);
    return true;
  }

  cycleMinerBobber() {
    if (!this.canFishInput() || this.prepPending) return false;
    const idx = BOBBER_CYCLE.indexOf(this.tackle.bobber);
    return this.equipBobber(BOBBER_CYCLE[(idx + 1) % BOBBER_CYCLE.length]);
  }

  clickCrabPot() {
    if (!this.canFishInput() || this.prepPending) return false;
    const res = harvestCrabPot(this.miner.crabPot);
    if (!res.ok) {
      audio.sfx('click');
      this.tipText(`🦀 蟹笼正在集鱼（${this.miner.crabPot.casts}/${this.miner.crabPot.needed}），每次抛钩自动+1`);
      return false;
    }
    this.crabHarvests += 1;
    this.addScore(res.coins);
    audio.sfx('coin');
    this.tipText(`🦀 蟹笼大丰收！自动捕捞入账 +${res.coins} 分！`, true);
    syncFishMinerHUD(this);
    return true;
  }

  cyclePartnerMode() {
    const order = ['sonar', 'anchor', 'row'];
    this.partnerMode = order[(order.indexOf(this.partnerMode) + 1) % order.length];
    audio.sfx('click');
    syncFishMinerHUD(this);
    return this.partnerMode;
  }

  triggerPartnerFishAssist() {
    if (!this.canFishInput() || this.prepPending || this.anchorCd > 0) return false;
    this.anchorCd = SHOP_SHEARS_COOLDOWN || 5;
    if (this.miner.state === 'haul') {
      this.coopBoostT = 5.0;
      this.anchorPulls += 1;
      this.aiAct = '涡轮助拉';
      audio.sfx('good');
      this.tipText('⚓ 搭档开启副绞盘合拉！拉回速度提升 +35%！');
    } else {
      gatherHighValueFishToCenter(this.miner, this.localLevel);
      this.sonarCast = true;
      this.sonarCount += 1;
      this.aiAct = '声呐聚鱼';
      audio.sfx('water');
      this.tipText('📡 声呐把大鱼聚到船下');
    }
    this.publishNet();
    syncFishMinerHUD(this);
    return true;
  }

  ventTension() {
    if (!this.canFishInput() || this.prepPending || this.miner.state !== 'haul') return false;
    this.miner.length = Math.max(0.03, this.miner.length - 0.18);
    this.tensionVents += 1;
    audio.sfx('good');
    this.tipText('⚡ 巧劲提拉滑轮！绳索瞬间收进一大截！');
    return true;
  }

  // ——— 大喵黄金涡轮绞盘技能 ———
  canMomoSkill() { return this.state === 'play' && !this.prepPending && Boolean(this.miner); }

  onMomoSkill() {
    if (!this.canFishInput() || !this.canMomoSkill()) return false;
    this.momoTurboT = 6.0;
    this.momoCastAssisted = true;
    if (this.observation) this.observation.momoAssisted = true;

    if (this.miner.state === 'haul' && this.miner.grabbed) {
      const target = this.miner.grabbed;
      const loot = this.miner.magnetLoot.splice(0);
      const reelMs = Math.max(120, Math.round(this.miner.haulElapsedMs || 180));
      const minProg = this.miner.minProgress ?? 1;
      const sideMode = this.miner.sideChestMode;
      const quickHook = Boolean(this.miner.quickCast);
      target.hooked = false;
      target.caught = true;
      this.miner.grabbed = null;
      this.miner.length = 0;
      this.miner.state = 'swing';
      this.phase = 'swing';
      this.observeHoldT = 0;
      refillTideIfNeeded(this.miner, false);
      this.resolveHauledItem({
        target, magnetLoot: loot, reelMs, minProgress: minProg,
        quickHook, sideChestMode: sideMode, rewardMult: 2, momoAssisted: true,
      });
      this.tipText('🐾 大喵黄金涡轮绞盘！猎物秒拉上船 · 本钩收益翻倍！', true);
      syncFishMinerHUD(this);
      return true;
    }

    gatherHighValueFishToCenter(this.miner, this.localLevel);
    this.tipText('🐾 大喵黄金涡轮全开！高价鱼群聚中 · 6秒 2.0x 极速卷线！', true);
    syncFishMinerHUD(this);
    return true;
  }

  // ——— 确定性结算入口（真实拉回上船与逻辑/联机测试共用同一套严谨结算） ———
  instantCatchFish(fishId = 'gold', opts = {}) {
    const validId = FISH_BY_ID[fishId] ? fishId : 'gold';
    const cat = FISH_BY_ID[validId];
    const target = spawnSpecTarget(MINER_SPECIES[validId] ? validId : 'gold', {
      x: 0, y: 0.6, king: Boolean(opts.king), value: Math.max(cat.price, opts.value || cat.price),
    });
    target.fishId = validId;
    target.name = cat.name;
    if (!this.observation && opts.withObservation !== false) this.beginCastObservation(Boolean(opts.quickHook));
    if (opts.treasureSeen && this.observation) {
      this.observation.treasureSeen = true;
      this.observation.decision = opts.decision === 'skip' || opts.decision === 'try' ? opts.decision : 'none';
    }
    return this.completeHaul(target, opts);
  }

  matchesTide(target) {
    if (!this.shiftTheme || target?.layer !== this.shiftTheme.id) return false;
    return target.isFish || target.kind === 'chest' || target.kind === 'diamond';
  }

  completeHaul(target, opts = {}) {
    if (!target || target.caught || target.fled || this.dead || S !== this.lifeSource) return false;
    target.hooked = false;
    target.caught = true;
    if (this.miner?.grabbed === target) {
      this.miner.grabbed = null;
      this.miner.length = 0;
      this.miner.state = 'swing';
      this.phase = 'swing';
    }
    return this.resolveHauledItem({
      target,
      magnetLoot: opts.magnetLoot || [],
      reelMs: Math.max(1, Math.round(Number(opts.reelMs) || 320)),
      minProgress: Number.isFinite(opts.minProgress) ? opts.minProgress : 1,
      quickHook: Boolean(opts.quickHook),
      sideChestMode: opts.decision || this.observation?.decision || 'none',
      rewardMult: Number(opts.rewardMult) || 1,
      momoAssisted: Boolean(opts.momoAssisted),
    });
  }

  resolveHauledItem(ev) {
    const { target, magnetLoot = [], reelMs = 280, minProgress = 1, quickHook = false, rewardMult = 1, momoAssisted = false } = ev;
    const source = this.lifeSource;
    if (!target || this.dead || source !== S) return false;

    const wp = minerNormToWorld(this.miner?.originX || 0, 0.05);
    fx.burst(this.scene, new THREE.Vector3(wp.x, STAGE_WATER_Y + 0.35, wp.z), {
      n: 10, colors: ['#fff6d6', '#ffa6c4', '#9be8ff'], speed: 1.8, up: 2.5, life: 0.55, size: 0.55,
    });

    // 非鱼水下目标：深海星钻、珍珠秘宝箱、旧靴子、沉重礁石
    if (!target.isFish || !target.fishId || !FISH_BY_ID[target.fishId]) {
      this.cancelObservation();
      let baseVal = target.value || 3;
      if (target.kind === 'chest' && this.tackle.clover) baseVal = 132;
      else if (target.kind === 'diamond' && this.tackle.clover) baseVal = 120;
      const earn = Math.max(1, Math.round(baseVal * rewardMult));
      this.addScore(earn);
      if (target.kind === 'chest' || target.kind === 'diamond') {
        this.treasureCatches += 1;
        if (this.matchesTide(target)) this.shiftCount++;
        this.setCombo(this.combo + 1);
        this.advanceChallenge({ ok: true, treasure: true });
        audio.sfx('fanfare');
        this.showCaughtBanner(target.icon, target.name, `+${earn} 分`);
        this.tipText(`✨ 捞起深海至宝【${target.icon}${target.name}】！入账 +${earn} 分！`, true);
      } else {
        this.setCombo(0);
        audio.sfx('pop');
        this.tipText(`👢 拉起了沉重${target.name}（+${earn}分）· 抓错重物可点右侧🧨爆竹秒断！`);
      }
      return true;
    }

    // 真鱼上船：严格走 13 种合法 FISH 图鉴、精确 2 键 fishBest、精确 6 键 fishKeep 与精确 9 键石头鱼讯
    const cat = FISH_BY_ID[target.fishId];
    const f = { ...cat, king: Boolean(target.king) };
    const obs = this.observation;
    if (obs) obs.settled = true;
    this.observeEl?.classList.add('hide');
    this.observeHoldT = 0;

    const treasureSeen = Boolean(obs?.treasureSeen);
    const decision = treasureSeen && (obs?.decision === 'skip' || obs?.decision === 'try') ? obs.decision : 'none';
    const treasureGot = Boolean(treasureSeen && decision === 'try');

    const sideChestBonus = treasureGot ? (this.tackle.clover ? 46 : 30) : 0;
    const magnetBonus = magnetLoot.reduce((sum, it) => sum + (it.value || 16), 0);
    const totalTreasureBonus = sideChestBonus + magnetBonus;
    if (totalTreasureBonus > 0 || magnetLoot.length > 0) this.treasureCatches += 1;

    const clampedMin = Number(clamp(Number.isFinite(minProgress) ? minProgress : 1, 0, 1).toFixed(2));
    const perfect = clampedMin >= 0.85;
    if (perfect) this.perfects += 1;
    if (quickHook) this.quickHooks += 1;
    if (clampedMin <= 0.8) this.recoveredCatches += 1;

    const discovery = applyLifeDiscovery(source, {
      type: 'fish_caught', minProgress: clampedMin <= 0.8 ? 0.1 : clampedMin, treasure: totalTreasureBonus,
    });

    this.caught += 1;
    if (this.matchesTide(target)) this.shiftCount++;
    stat('fish_caught');
    if (source !== S || this.dead) return false;
    bus.emit('found', 'fish', f.id);
    if (source !== S || this.dead) return false;

    if (!this.bestFish || f.price > this.bestFish.price) this.bestFish = f;

    const astralActive = astralFishingActive(S.clock);
    const quality = evalMinerQuality({ perfectHaul: perfect, cloverActive: this.tackle.clover, king: f.king, value: target.value || f.price });
    const aberration = rollMinerAberration(target, astralActive);
    if (aberration) {
      this.aberrationsCaught += 1;
      S.live.astralDyes = S.live.astralDyes && typeof S.live.astralDyes === 'object' ? S.live.astralDyes : {};
      S.live.astralDyes[aberration.dyeId] = (Number(S.live.astralDyes[aberration.dyeId]) || 0) + 1;
    }

    const lengthCm = fishLengthCm(f.id, this.lengthSeq++);
    const freshRecord = this.recordFishLength(f.id, lengthCm);
    if (!this.bestLength || lengthCm > this.bestLength.lengthCm) {
      this.bestLength = { fishId: f.id, name: f.name, lengthCm };
    }

    const sonarMult = this.sonarCast ? 1.15 : 1;
    this.sonarCast = false;
    const rawScore = ((target.value || f.price) * quality.mult * (aberration ? aberration.bonusMult : 1) * (f.king ? 1.25 : 1)
      + totalTreasureBonus + Math.min(this.combo, 6) * 2) * ruleMul(this.modifier?.id) * sonarMult * rewardMult;
    const previous = this.score;
    this.addScore(Math.max(1, Math.round(rawScore)));
    // 加速与金色时刻会改变入账分值，选择保留时只撤回这次入账。
    const earn = this.score - previous;
    this.setCombo(this.combo + 1);
    this.lastCatch = { fishId: f.id, name: f.name, price: f.price, earn, lengthCm, perfect, king: f.king, qualityBadge: quality.badge, aberration };

    this.queueDeck(f, earn, lengthCm);
    this.replaceIntent = null;
    if (!this.keep) this.renderKeepCard();
    this.advanceChallenge({ ok: true, fishId: f.id, perfect, treasure: totalTreasureBonus > 0 });

    // 精确 9 键石头鱼讯 outcome 契约（严禁多键少键）
    const outcome = {
      fishId: f.id,
      quickHook: Boolean(quickHook),
      minProgress: clampedMin,
      perfect: Boolean(perfect),
      reelMs: Math.max(1, Math.round(Number(reelMs) || 280)),
      treasureSeen,
      decision: treasureSeen ? decision : 'none',
      treasureGot: Boolean(treasureSeen && decision === 'try' && treasureGot),
      momoAssisted: Boolean(momoAssisted || obs?.momoAssisted || this.momoCastAssisted),
    };
    this.momoCastAssisted = false;
    this.observation = null;
    if (obs?.token) residentLife.finishFishingObservation(obs.token, outcome);

    let stored = false;
    try { stored = flushSave(); } catch (_) { stored = false; }
    if (!stored) save();
    if (stored && discovery.changed && source === S) bus.emit('lifeDiscovery', discovery);

    audio.sfx(f.king || f.price >= 44 ? 'fanfare' : perfect ? 'perfect' : 'success');
    this.nikkiCheerT = 0.95;
    this.nikki?.setPose('cheer');
    const catchName = target.name || f.name;
    this.showCaughtBanner(null, `${f.king ? '👑' : ''}${catchName}`, `${lengthCm}cm · +${earn}`, target);

    const tags = [
      quality.badge, aberration ? `${aberration.badge}【${aberration.name}】` : '',
      magnetLoot.length ? `🧲磁吸+${magnetBonus}` : '', freshRecord ? '📏新纪录!' : '',
    ].filter(Boolean).join(' · ');
    const saveWarn = !stored ? '（存储空间不足，暂未保存）' : '';
    this.tipText(`🎉 抓上 ${catchName}（${lengthCm}cm）+${earn}分${tags ? ' · ' + tags : ''}${saveWarn}`, f.king);
    return true;
  }

  showCaughtBanner(iconTxt, title, sub, target = null) {
    if (!this.popEl) return;
    clearTimeout(this.catchTimer);
    const variant = target?.king ? 'legendary' : target?.specId;
    const art = target?.fishId
      ? h('img', { src: fishIco(target.fishId, variant), alt: title })
      : h('div', { class: 'caught-emoji' }, iconTxt || '✨');
    this.popEl.replaceChildren(
      art,
      h('b', {}, title),
      h('span', { class: 'fish-len' }, sub),
    );
    this.popEl.classList.remove('hide');
    this.catchTimer = setTimeout(() => { this.popEl?.classList.add('hide'); }, 1150);
  }

  // ——— 精确存档纪录：fishRecords 与精确 2 键 fishBest、精确 6 键 fishKeep ———
  recordFishLength(fishId, lengthCm) {
    if (!Number.isFinite(lengthCm) || lengthCm <= 0) return false;
    if (!S.live.fishRecords || typeof S.live.fishRecords !== 'object') S.live.fishRecords = {};
    const prev = Number(S.live.fishRecords[fishId]) || 0;
    const fresh = lengthCm > prev;
    if (fresh) S.live.fishRecords[fishId] = lengthCm;
    const prevBest = Number(S.live.fishBest?.lengthCm) || 0;
    const bestFresh = lengthCm > prevBest || (S.live.fishBest && Object.keys(S.live.fishBest).length !== 2);
    if (lengthCm >= prevBest && (lengthCm > prevBest || bestFresh)) S.live.fishBest = { fishId, lengthCm };
    return fresh || lengthCm > prevBest;
  }

  chooseKeepFish(mode) {
    if (!['home', 'gift'].includes(mode) || !this.canFishInput()) return false;
    const previous = S.live.fishKeep;
    if (this.keep && (previous!==this.keep || this.keep.mode===mode)) return false;
    if (mode==='gift' && !canSendFish(S)) return false;
    const caught = this.lastCatch;
    if (!this.keep && (!caught || this.autoSellAll)) return false;
    const intent = this.replaceIntent;
    if (intent && (intent.expected !== previous || intent.caught !== caught || intent.fingerprint !== keepFingerprint(previous))) {
      this.dismissKeepPrompt();
      this.tipText('保留位已变化，这一钩只计分，没有替换。', true);
      return false;
    }
    if (!this.keep && previous && intent?.mode !== mode) {
      this.replaceIntent = { expected:previous, fingerprint:keepFingerprint(previous), mode, caught };
      this.renderKeepCard();
      return false;
    }
    const item = this.keep || { ...caught, spot:this.spot?.id || 'dock' };
    if (!keepCatch(this.lifeSource,previous,item,mode)) {
      this.tipText('保留失败，分数和原来的鱼都还在。请重试。',true);
      return false;
    }
    if (!this.keep) {
      this.score = Math.max(0, this.score - caught.earn);
      if (this.scoreEl) this.scoreEl.textContent = fmt(this.score);
      this.syncGoalProgress?.();
    }
    this.keep = S.live.fishKeep;
    this.replaceIntent = null;
    this.renderKeepCard();
    audio.sfx('good');
    return true;
  }

  keepFish(mode) { return this.chooseKeepFish(mode); }
  cancelKeepReplacement() {
    if (!this.replaceIntent) return;
    this.dismissKeepPrompt();
    this.tipText('已取消，原鱼保留，这一钩照常计分。');
  }
  setAutoSellAll() {
    if (this.keep || this.replaceIntent) return false;
    this.autoSellAll = true;
    this.dismissKeepPrompt();
    audio.sfx('click');
    this.tipText('💰 本局渔获自动全部出售，不再逐条询问');
    return true;
  }
  dismissKeepPrompt() {
    clearTimeout(this.keepTimer);
    this.replaceIntent = null;
    if (!this.keep) this.lastCatch = null;
    this.keepEl?.classList.add('hide');
  }
  renderKeepCard() {
    if (!this.keepEl) return;
    clearTimeout(this.keepTimer);
    const item = this.keep || this.lastCatch;
    if (!item || this.autoSellAll) { this.keepEl.classList.add('hide'); return; }
    this.keepEl.classList.remove('hide');
    const next = this.replaceIntent?.mode;
    const allowGift = canSendFish(S);
    this.keepHomeBtn.textContent = next==='home' ? '确认替换 · 回家' : '带回家园';
    this.keepGiftBtn.textContent = !allowGift ? '鱼笺已集齐' : next==='gift' ? '确认替换 · 送礼' : '留着送礼';
    this.keepHomeBtn.disabled = this.keep?.mode === 'home';
    this.keepGiftBtn.disabled = this.keep?.mode === 'gift' || !allowGift;
    if (this.keepSellAllBtn) {
      this.keepSellAllBtn.hidden = !!this.keep;
      this.keepSellAllBtn.dataset.fishKeep = next ? 'cancel' : 'sell-all';
      this.keepSellAllBtn.textContent = next ? '取消替换 · 只计分' : '本局都卖掉';
    }
    const name = item.name+' · '+item.lengthCm+' cm';
    if (this.keep) {
      const home = item.mode==='home';
      this.keepTitleEl.textContent = '已留 '+name+' · '+(home ? '带回家园' : '留着送礼');
      this.keepInfoEl.textContent = home ? '地图 → 钓场 → 水馆布景，已存水景优先展示。' : '水馆观察册里选街坊，见面再送出。';
    } else {
      const old = keptFish(S);
      const label = old ? FISH_BY_ID[old.fishId].name+' '+old.lengthCm+' cm（'+(old.mode==='home' ? '家园' : '待赠')+'）' : '上次保留的鱼';
      this.keepTitleEl.textContent = next ? '新鱼 · '+name+' '+(item.qualityBadge || '普通') : '要留下 '+name+' 吗？';
      this.keepInfoEl.textContent = next ? '放走'+label+'，无法找回。留新鱼扣回 '+item.earn+' 分。' : '留下扣回 '+item.earn+' 分，继续出钩则计分。';
    }
    this.keepTimer = setTimeout(() => this.dismissKeepPrompt(), next ? 12000 : 5000);
  }

  advanceChallenge(outcome) {
    if (!this.challenge || this.challengeProgress.done) return false;
    const step = challengeStep(this.challengeProgress, this.challenge.id, outcome);
    this.challengeProgress = { ...step.progress, done: step.done };
    if (step.done && !this._challengeRewarded) {
      this._challengeRewarded = true;
      this.addScore(20);
      audio.sfx('fanfare');
      this.tipText(`🏆 今日挑战达成【${this.challenge.name}】奖励 +20 分！`, true);
    }
    return step.done;
  }

  pauseDetails() {
    const ch = this.challenge, p = this.challengeProgress;
    if (!ch || !p) return '';
    const amount = { variety: p.chain.length, perfect: p.streak, treasure: p.treasure }[ch.id];
    const now = p.done ? '已完成' : `${amount}/${ch.need}`;
    return `今日挑战「${ch.name}」${now}。`;
  }

  stageTrialStatus() {
    if (this.endless) return null;
    const d = this.director || fishStageDirector(this.stage || 1);
    const goal = d.trialGoal || 2;
    const cur = d.trialKind === 'perfect' ? this.perfects
      : d.trialKind === 'quick' ? this.quickHooks
      : d.trialKind === 'treasure' ? this.treasureCatches : this.caught;
    return { title: d.title, label: d.trialLabel, cur, goal, progress: cur, target: goal, bonus: d.bonus || 20, done: cur >= goal };
  }

  coachDoneCount() { return this.caught || 0; }
  coachStep() {
    const st = this.miner?.state;
    if (st === 'swing') {
      const aimed = this.castBtn?.classList.contains('ready');
      return { text: aimed ? '瞄准鱼影啦！点水面抛钩' : '看准金爪摆动方向，虚线对准鱼儿时点水面', el: this.castBtn || null };
    }
    if (st === 'shoot') return { text: '金爪下潜中… 抓到鱼会自动拉回船上', el: null };
    if (st === 'haul') {
      const junk = this.miner.grabbed?.kind === 'junk' && this.tackle.scissors > 0;
      return { text: junk ? '钩到沉重杂物了！点剪刀剪断，省下时间' : '抓牢啦！正在把渔获拉回船上…', el: junk ? this.castBtn : null };
    }
    return { text: '对准游过的鱼影，点水面抓鱼', el: this.castBtn || null };
  }

  partnerAutoStep() {
    if (!this.canFishInput() || this.prepPending || this.coop || this.anchorCd > 0) return false;
    if (this.partnerMode === 'anchor' && this.miner.state === 'haul' && (this.miner.grabbed?.weight || 1) >= 1.5) {
      return this.triggerPartnerFishAssist();
    }
    if (this.partnerMode === 'sonar' && this.miner.state === 'swing' && !this.sonarCast) {
      return this.triggerPartnerFishAssist();
    }
    return false;
  }

  // 一钩只在首次进入回收时结算失误。主动剪线和带回杂物不走这个分支。
  missHook(reason, hint) {
    this.cancelObservation();
    if (!this.endless || !this.playing || this.net) return this.tipText(hint);
    const before = this.lives;
    this.loseLife(reason);
    const loss = before - this.lives;
    this.tipText(`${reason} · ${loss ? `爱心 −${loss}` : '护盾抵挡'}`);
  }

  // 无尽潮汐：撑得越久鱼越快、绳摆越急，水母也越来越多；「慢一点」按同一个速度放慢。
  syncEndlessTide() {
    if (!this.endless || this.net || !this.miner) return;
    const slow = this.slow ? 0.8 : 1;
    this.miner.tempo = clamp(1 + (this.pressure / slow - 1) * 0.38, 1, 2.3) * slow;
    this.miner.extraJelly = clamp(Math.floor(this.miner.wave / 2) - 2 * (this.perks.fuse || 0), 0, 4);
    this.miner.extraTreasure = Math.min(3, this.perks.chestmap || 0);
  }

  applyTidePerk(id) {
    if (id === 'fuse') {
      this.tackle.scissors = Math.min(6, this.tackle.scissors + 2);
      for (const t of this.miner.targets) if (t.kind === 'jellyfish' && !t.hooked) t.fled = true;
    } else {
      const side = this.miner.originX > 0 ? -1 : 1;
      this.miner.targets.push(spawnSpecTarget('pearl_chest', { x: side * 0.5, y: 0.82 }), spawnSpecTarget('star_diamond', { x: side * 0.28, y: 0.72 }));
    }
    this.syncEndlessTide();
    syncFishMinerHUD(this);
  }

  // ——— 主循环 step/tick ———
  step(dt) {
    if (!this.miner || this.prepPending) return;
    if (this.momoTurboT > 0) this.momoTurboT = Math.max(0, this.momoTurboT - dt);
    if (this.coopBoostT > 0) this.coopBoostT = Math.max(0, this.coopBoostT - dt);
    if (this.anchorCd > 0) this.anchorCd = Math.max(0, this.anchorCd - dt);
    if (this.rowPulseT > 0) this.rowPulseT = Math.max(0, this.rowPulseT - dt);
    if (this.nikkiCheerT > 0) this.nikkiCheerT = Math.max(0, this.nikkiCheerT - dt);

    if (this.observeHoldT > 0) {
      this.observeHoldT = Math.max(0, this.observeHoldT - dt);
      if (this.observeHoldT === 0) this.observeEl?.classList.add('hide');
      this.phase = this.miner.state;
      return;
    }

    this.syncEndlessTide();
    const prevWave = this.miner.wave;
    const events = stepMiner(this.miner, dt, this.minerGear());
    this.phase = this.miner.state;
    if (this.miner.wave > prevWave) {
      this.tackle.scissors = Math.max(this.tackle.scissors, Math.min(4, this.tackle.scissors + 1));
      this.tipText(`🌊 新一波潮汐鱼群涌入海湾（第 ${this.miner.wave} 波）！赠送 🧨爆竹+1`);
    }

    for (const ev of events) {
      if (ev.type === 'hooked') {
        audio.sfx('water');
        const junk = ev.target.kind === 'junk';
        this.nikki?.emote?.(junk ? 'sweat' : 'exclaim', { force: true });
        const tip = this.matchesTide(ev.target) ? '★ 拉回船上计入主题' : '抓牢了，等它上船';
        this.tipText(junk && this.tackle.scissors > 0 ? '再按一次可剪线丢弃' : tip, junk);
      } else if (ev.type === 'jelly_bounce') {
        audio.sfx('error');
        this.nikki?.emote?.('sweat', { force: true }); this.nikki?.expression?.('surprise', 1);
        this.missHook('碰到水母', '🪼 误触水母被轻弹回钩！可用右侧🧨爆竹提前惊走水母');
      } else if (ev.type === 'missed') {
        this.nikki?.emote?.('dots'); this.nikki?.expression?.('sad', 1.2);
        this.missHook('空钩', '⚓ 未命中目标，空爪轻快收回中…');
      } else if (ev.type === 'magnet_loot') {
        audio.sfx('coin');
        this.tipText(`🧲 寻宝磁铁顺路吸住了 ${ev.item.icon}${ev.item.name}！`);
      } else if (ev.type === 'side_chest_seen') {
        this.openObservationTreasurePrompt(ev.target);
      } else if (ev.type === 'hauled') {
        this.resolveHauledItem(ev);
      }
    }
  }

  tick(dt) {
    // 提示说完就收起，换了新提示再出现
    if (this.tipShown > 0 && !this.prepPending) { this.tipShown -= dt; if (this.tipShown <= 0) this.tipEl?.classList.add('rest'); }
    if (this.net && this.state === 'play') {
      this.netT = (this.netT || 0) + dt;
      if (this.netT >= 0.5) { this.netT = 0; this.publishNet(); }
    }
    if (!this.prepPending) this.runPartnerAI(dt, () => this.partnerAutoStep(), 1.1);
    if (this.paused || this.dead || S !== this.lifeSource || app.view !== this || app.suspended || app.orientationBlocked) return;
    if (this.state === 'play' && !this.prepPending) this.step(dt);
    syncFishBayScene(this, dt);
    syncFishMinerHUD(this);
  }

  onPause() { this.rowHoldDir = 0; this.rowKeys = { left: false, right: false }; this.observeActionsEl?.classList.add('hide'); }

  onResume() {
    if (this.observeHoldT > 0 && this.observation && !this.observation.settled) {
      this.observeActionsEl?.classList.remove('hide');
    }
  }

  onFinish() {
    const trial = this.stageTrialStatus();
    if (trial?.done && !this._trialRewarded) { this._trialRewarded = true; this.addScore(trial.bonus); }
    if (this.net) {
      const net = this.net;
      void net.publishNow({
        ...this.netHostState(), phase: 'over', jobs: [], summary: { packs: this.netPacks, bonus: Math.round(this.netBonus) },
      }).finally(() => setTimeout(() => net.leave(), 1500));
      if (this.game.playOpts) this.game.playOpts.net = null;
    }
    this.cancelObservation();
    clearTimeout(this.catchTimer); clearTimeout(this.keepTimer);
    this.prepEl?.classList.add('hide'); this.keepEl?.classList.add('hide'); this.observeEl?.classList.add('hide');
  }
  onExit() {
    if (this.net) { const net = this.net; this.net = null; void net.leave?.(); }
    this.cancelObservation(); clearTimeout(this.catchTimer); clearTimeout(this.keepTimer);
    this.offLifeState?.(); this.offLifeState = null; super.onExit();
  }
  resultLines() {
    const trial = this.stageTrialStatus(), bestRec = S.live?.fishBest;
    const bestRecName = bestRec?.fishId ? (FISH_BY_ID[bestRec.fishId]?.name || bestRec.fishId) : '';
    const lines = [
      ['海湾得分', this.score],
      ...(trial ? [['本关试炼', `${trial.title} · ${trial.label}（${trial.cur}/${trial.goal}${trial.done ? ' · 已达成' : ''}）`]] : []),
      ['抓获真鱼', `${this.caught} 条（潮汐第 ${this.miner?.wave || 1} 波）`],
      ['顺畅拉回 / 果断神钩', `${this.perfects} / ${this.quickHooks} 次`],
      ['险中收回 / 鱼宝两全', `${this.recoveredCatches} / ${this.treasureCatches} 次`],
      ['海湾剖面 / 金爪改装', `${this.spot.name} · ${this.prepTool.name}`],
    ];
    if (this.bestFish) lines.push(['本局鱼王珍品', this.bestFish.name]);
    if (this.bestLength) lines.push(['本局最长', `${this.bestLength.lengthCm} cm · ${this.bestLength.name}`]);
    if (bestRec?.lengthCm > 0) lines.push(['历史长度纪录', `${bestRecName} ${bestRec.lengthCm} cm`]);
    lines.push(['保留鱼', this.keep ? `${this.keep.name} ${this.keep.lengthCm} cm · ${this.keep.mode === 'home' ? '家园展示' : '送居民'}` : '未保留，全部售出']);
    if (this.crabHarvests > 0) lines.push(['🦀 蟹笼丰收', `${this.crabHarvests} 笼`]);
    if (this.aberrationsCaught > 0) lines.push(['🌌 星夜奇珍异变', `${this.aberrationsCaught} 条`]);
    if (this.netPacks) lines.push(['船夫联机处理', `${this.netPacks} 条 · 追加 +${Math.round(this.netBonus)}`]);
    return lines;
  }
}
