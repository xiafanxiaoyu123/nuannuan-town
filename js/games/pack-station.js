// 两台设备联机的“搭档工作台”通用部分（花店 3D 打包台、面包房 3D 裱花台、渔港 3D 甲板台共用）。
// 搭档在自己设备上只看到房主送来的活，每份按本店五步完成，把各步完成度交给房主，房主按品质交付并加成。
// 支持无单期“前置备料池”（攒极速工签跳过前序步骤）与跨屏叮铃/隔空击掌互动。
import { THREE, disposeSceneResources } from '../core/kit.js';
import { app } from '../core/app.js';
import { MiniGame } from './common.js';
import { addCoins, stat, flushSave } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, wait } from '../core/util.js';
import { ui } from '../ui/ui.js';
import { pingPong } from '../shared/flower-pack.js';
import { S } from '../core/state.js';
import { rollCraftDrops, craftDropLines } from '../shared/craft-mats.js';
import { pickAt, objectScreenPoint } from './touch-stations.js';

export class PackStationGame extends MiniGame {
  // o: { shopId, stepInfo, title, roomTitle, unit, waitText, emptyText, ability, abilityCd, abilityToast, statKey, focus }
  constructor(game, room, o) {
    super(game, o.shopId, { duration: 600, stars: [1e9, 1e9, 1e9] });
    this.room = room;
    this.cfg = o;
    this.stepInfo = o.stepInfo;
    this.refAspect = 1.7;
    this.job = null;         // 当前正在处理的一份活
    this.step = 0;           // 0..4，对应 stepInfo
    this.stepT = 0;
    this.doneIds = new Set();
    this.packs = [];         // 本机完成的记录
    this.hostOver = false;
    // 前置备料池与跨屏默契互动状态
    this.prepHits = 0;       // 0..2，满3次合成1枚极速工签
    this.prepStamps = 0;     // 最多存 2 枚 ⚡极速工签
    this.focusBuffT = 0;     // 隔空击掌默契加速剩余时间
    this.bellCd = 0;
    this.packStreak = 0;     // 连续高品质完成连携数
    this.stationPicks = [];  // 台面可点/可拖 3D 物件
    this.targetPickObj = null;
    this.build();
    this.camBasePos = this.camera ? this.camera.position.clone() : null;
    this.mountStation();
    this.room.setHandler((e) => this.onRoom(e));
  }

  tagStationPick(obj, kind, index = 0, extra = {}) {
    if (!obj) return null;
    obj.userData.pick = { kind, index, ...extra };
    if (!this.stationPicks.includes(obj)) this.stationPicks.push(obj);
    return obj;
  }

  stationTargets() {
    const list = [...(this.stationPicks || [])];
    if (this.stemEls) {
      this.stemEls.forEach((m, idx) => {
        if (m && !this.stems?.[idx]?.placed) {
          m.userData.pick = { kind: 'stem', index: idx, icon: '🌸' };
          if (!list.includes(m)) list.push(m);
        }
      });
    }
    if (this.scissors?.visible) {
      this.scissors.userData.pick = { kind: 'trim', index: 0, icon: '✂️' };
      if (!list.includes(this.scissors)) list.push(this.scissors);
    }
    if (this.ribbon) {
      this.ribbon.userData.pick = { kind: 'tie', index: 0, icon: '🎀' };
      if (!list.includes(this.ribbon)) list.push(this.ribbon);
    }
    const tgt = this.targetPickObj || this.board || this.holder;
    if (tgt) {
      if (!tgt.userData?.pick) tgt.userData.pick = { kind: 'target', index: 0, icon: '🎯' };
      if (!list.includes(tgt)) list.push(tgt);
    }
    return list;
  }

  stationScreenPoint(kind, index = 0) {
    let obj = null;
    if (['target', 'bread', 'loaf', 'bouquet', 'board', 'holder'].includes(kind)) {
      obj = this.targetPickObj || this.board || this.holder;
    } else if (kind === 'stem') {
      obj = this.stemEls?.[index];
    } else {
      obj = this.stationTargets().find((o) => o.userData?.pick?.kind === kind && (o.userData?.pick?.index ?? 0) === index);
    }
    return objectScreenPoint(this, obj, 0);
  }

  snapMeterToZone(stepId = this.stepInfo[this.step]?.id) {
    const m = this.meterFor(stepId);
    if (!m) return;
    this.stepT = ((m.zone[0] + m.zone[1]) / 2) / m.speed;
  }

  dropTargetAt(x, y) {
    const hit = pickAt(this, x, y, this.stationTargets());
    if (hit) return hit;
    const el = document.elementFromPoint(x, y)?.closest?.('[data-fpk-job],[data-fpk-panel]');
    if (el?.hasAttribute?.('data-fpk-job')) return { kind: 'target', index: 0 };
    if (this.camera && this.cfg?.focus) {
      const p = app.project(this.cfg.focus.clone(), this.camera);
      if (Math.hypot(x - p.x, y - p.y) <= 165) return { kind: 'target', index: 0 };
    }
    return null;
  }

  applyStationAction(src, swipeDir = null) {
    if (!this.playing) return false;
    if (!this.job) { this.onPrepAction(); return true; }
    if (src?.kind === 'act' && src.key) { this.press(src.key); return true; }
    const stepId = this.stepInfo[this.step]?.id;
    if (!stepId) return false;
    if (stepId === 'glaze') {
      const idx = src?.kind === 'glaze' ? (src.index ?? 0) : Math.max(0, ['berry', 'lemon', 'matcha'].indexOf(this.job.want || 'berry'));
      this.press('n' + (idx + 1)); return true;
    }
    if (stepId === 'pipe') {
      const dir = (src?.kind === 'pipe' || src?.kind === 'target' || !swipeDir) ? (this.pipes?.[this.pipeAt] || 'right') : (this.pipes?.[this.pipeAt] || swipeDir);
      this.press(dir); return true;
    }
    if (stepId === 'cut' || stepId === 'seal' || stepId === 'trim' || stepId === 'tie') {
      this.snapMeterToZone(stepId);
      this.press('go'); return true;
    }
    if (stepId === 'bag') {
      const idx = src?.kind === 'bag' ? (src.index ?? 0) : (this.job.vip ? 1 : 0);
      this.press('n' + (idx + 1)); return true;
    }
    if (stepId === 'arrange') {
      if (src?.kind === 'stem' && typeof this.pickStem === 'function') { this.pickStem(src.index); return true; }
      if (typeof this.arrangeChoices === 'function') {
        const ch = this.arrangeChoices();
        const k = this.picked === 0 ? ch.findIndex((i) => this.stems?.[i]?.kind === 'main') : 0;
        if (k >= 0) { this.press('n' + (k + 1)); return true; }
      }
    }
    if (stepId === 'wrap') {
      if (!this.wrapChosen) {
        const idx = src?.kind === 'wrap' ? (src.index ?? 0) : 0;
        this.press('n' + (idx + 1)); return true;
      }
      this.press(this.folds?.[this.foldAt] || swipeDir || 'up'); return true;
    }
    if (stepId === 'card') {
      const idx = src?.kind === 'card' ? (src.index ?? 0) : 0;
      this.press('n' + (idx + 1)); return true;
    }
    return false;
  }

  tapStation(pick) {
    if (!this.playing || !pick) return false;
    return this.applyStationAction(pick, null);
  }

  dropStation(src, target, delta = {}) {
    if (!this.playing || !src) return false;
    const dx = delta.dx || 0, dy = delta.dy || 0;
    const swipeDir = Math.hypot(dx, dy) > 18 ? (Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')) : null;
    if (target?.kind === 'target' || src.kind === 'target' || swipeDir) {
      return this.applyStationAction(src, swipeDir);
    }
    return false;
  }

  attachStationPointer() {
    const canvas = app.renderer?.domElement;
    if (!canvas || !this.hudEl) return;
    this.ghostEl = h('div', { class: 'touch-ghost hide', 'aria-hidden': 'true' });
    this.hudEl.append(this.ghostEl);
    let down = null;
    const end = () => { down = null; this.ghostEl?.classList.add('hide'); };
    this.on(canvas, 'pointerdown', (e) => {
      if (!this.playing || (e.button ?? 0) > 0 || down) return;
      const pick = pickAt(this, e.clientX, e.clientY, this.stationTargets()) || { kind: 'target', index: 0, icon: '✨' };
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, pick, dragging: false, onCanvas: true };
    });
    this.on(this.actionsEl, 'pointerdown', (e) => {
      const btn = e.target?.closest?.('[data-fpk-act]');
      if (!this.playing || !btn || btn.disabled || (e.button ?? 0) > 0 || down) return;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, pick: { kind: 'act', key: btn.dataset.fpkAct, icon: btn.textContent.trim().slice(0, 2) || '✨' }, dragging: false, onCanvas: false };
    });
    this.on(window, 'pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      if (!down.dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) {
        down.dragging = true;
        this.ghostEl.replaceChildren(h('span', {}, down.pick?.icon || '✨'));
        this.ghostEl.classList.remove('hide');
      }
      if (down.dragging) {
        this.ghostEl.style.left = e.clientX + 'px';
        this.ghostEl.style.top = e.clientY + 'px';
      }
    });
    this.on(window, 'pointerup', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const d = down;
      end();
      if (!this.playing) return;
      if (d.dragging) this.dropStation(d.pick, this.dropTargetAt(e.clientX, e.clientY), { dx: e.clientX - d.x, dy: e.clientY - d.y });
      else if (d.onCanvas) this.tapStation(d.pick);
    });
    this.on(window, 'pointercancel', (e) => { if (down && e.pointerId === down.id) end(); });
    this.on(window, 'blur', end);
  }

  mountStation() {
    const c = this.cfg;
    this.waitEl = h('div', { class: 'fpk-wait bento-stat-bar', 'data-fpk-wait': '' }, c.waitText);
    this.jobEl = h('div', { class: 'fpk-job bento-row-card', 'data-fpk-job': '' });
    this.stepsEl = h('div', { class: 'fpk-steps bento-stat-bar' }, ...this.stepInfo.map((s, i) => h('span', { class: 'fpk-step bento-tile', 'data-fpk-step': s.id }, `${i + 1} ${s.name}`)));
    this.hintEl = h('div', { class: 'fpk-hint bento-row-card', 'data-fpk-hint': '' });
    this.meterFill = h('i', { class: 'fpk-needle' });
    this.meterEl = h('div', { class: 'fpk-meter bento-stat-bar', hidden: true }, h('span', { class: 'fpk-zone' }), this.meterFill);
    this.actionsEl = h('div', {
      class: 'fpk-actions bento-row-card', 'data-fpk-actions': '',
      onkeydown: (e) => {
        if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.currentTarget.querySelector('[data-fpk-act="left"]')) return;
        const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
        const idx = btns.indexOf(e.target?.closest?.('button'));
        if (idx >= 0 && btns.length > 1) {
          e.preventDefault(); e.stopPropagation();
          btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true }); audio.sfx('tab');
        }
      },
    });
    this.prepBtn = h('button', {
      type: 'button', class: 'btn sm fpk-prep bento-tile', 'data-fpk-prep': '',
      title: '空闲时按 P 预备耗材攒极速签；有活时按 P 消耗极速签直接满分完成当前步骤',
      onclick: () => this.onPrepAction(),
    }, '⚡备料 0/2');
    this.bellBtn = h('button', {
      type: 'button', class: 'btn sm fpk-bell bento-tile', 'data-fpk-bell': '',
      title: '按 V 摇响铜铃提醒房主，或隔空击掌触发 5s 默契加速',
      onclick: () => this.ringBell(),
    }, '🔔叮铃');
    this.shearsBtn = h('button', { type: 'button', class: 'btn sm fpk-shears bento-tile', 'data-fpk-shears': '', onclick: () => this.useAbility() }, c.ability);
    this.streakEl = h('span', { class: 'fpk-streak bento-tile', 'data-fpk-streak': '', hidden: true }, '✨连携×0');
    this.queueEl = h('div', { class: 'fpk-queue bento-stat-bar', 'data-fpk-queue': '' });
    this.panelEl = h('div', { class: 'fpk-panel card bento-row-card', 'data-fpk-panel': c.shopId },
      h('div', {
        class: 'fpk-head bento-stat-bar',
        onkeydown: (e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
          const idx = btns.indexOf(e.target?.closest?.('button'));
          if (idx >= 0 && btns.length > 1) {
            e.preventDefault(); e.stopPropagation();
            btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true }); audio.sfx('tab');
          }
        },
      }, h('b', {}, c.title), this.queueEl, this.streakEl, this.prepBtn, this.bellBtn, this.shearsBtn),
      this.jobEl, this.stepsEl, this.hintEl, this.meterEl, this.actionsEl);
    this.mountHUD([this.waitEl, this.panelEl]);
    this.hudEl.classList.add('fpk-hud');
    this.coopEl?.remove();
    this.goalEl?.remove();
    this.momoSkillBtn?.remove(); // 大喵绝招作用在房主那边，搭档端不显示
    this.hudEl.querySelector('.gtop .name').textContent = `${this.shop.name} · ${c.roomTitle} · ${this.room.lan ? '局域网' : '房间 ' + this.room.code}`;
    this.on(window, 'keydown', (e) => {
      if (e.repeat || e.isComposing || e.defaultPrevented || !this.playing || ui.modals > 0) return;
      if (e.target?.closest?.('input,textarea,select,[contenteditable="true"],.veil,.modal,.ig-chat-drawer,[data-ig-chat-drawer]')) return;
      if (e.code === 'KeyP') { e.preventDefault(); this.onPrepAction(); return; }
      if (e.code === 'KeyV') { e.preventDefault(); this.ringBell(); return; }
      if (!this.job) return;
      const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
      if (map[e.code]) { e.preventDefault(); this.press(map[e.code]); }
      else if ((e.code === 'Space' || e.code === 'Enter') && !e.target?.closest?.('.fpk-head button, .gquit, [role="button"]')) { e.preventDefault(); this.press('go'); }
      else if (/^Digit[1-5]$/.test(e.code)) this.press('n' + e.code.slice(5));
    });
    this.attachStationPointer();
    this.renderPanel();
  }

  // ——— 前置备料池与跨屏叮铃/击掌 ———
  onPrepAction() {
    if (!this.playing) return;
    if (this.job && this.step >= this.stepInfo.length) return;
    if (!this.job) {
      if (this.prepStamps >= 2) {
        ui.toast('⚡ 极速工签已满（2/2），来单后按 P 可直接秒过工序！', { life: 1600 });
        return;
      }
      this.prepHits++;
      audio.sfx('chop');
      const pos = this.cfg.focus.clone().add(new THREE.Vector3(0, 0.45, 0));
      fx.sparkle(this.scene, pos, 6, ['#ffe27a', '#9fe0c5', '#ffffff']);
      if (this.prepHits >= 3) {
        this.prepHits = 0;
        this.prepStamps = Math.min(2, this.prepStamps + 1);
        this.addScore(5);
        audio.sfx('bell');
        this.floatAt(pos.clone().add(new THREE.Vector3(0, 0.5, 0)), `⚡ 备好极速工签 (${this.prepStamps}/2) +5`, 'good');
      } else {
        this.floatAt(pos.clone().add(new THREE.Vector3(0, 0.4, 0)), `✂️ 前置备料 ${this.prepHits}/3`, 'coin');
      }
      this.renderPanel();
      return;
    }
    if (this.prepStamps <= 0) {
      audio.sfx('error');
      ui.toast('还没有极速工签：空闲等单时按 P 可提前备料攒签', { life: 1800 });
      return;
    }
    // 消耗 1 枚极速工签，直接以 100% 完美度完成当前步骤
    this.prepStamps--;
    audio.sfx('harvest');
    const pos = this.cfg.focus.clone().add(new THREE.Vector3(0, 0.75, 0.2));
    fx.sparkle(this.scene, pos, 12, ['#ffd76a', '#ff8fb1', '#ffffff']);
    this.floatAt(pos, '⚡ 极速工签 · 秒过满分！', 'good');
    this.onSkipStep?.(this.stepInfo[this.step]?.id);
    this.finishStep(1);
    this.renderPanel();
  }
  prepAction() { return this.onPrepAction(); }
  ringPartnerBell() { return this.ringBell(); }

  ringBell() {
    if (!this.playing || this.bellCd > 0) return;
    this.bellCd = 2.5;
    audio.sfx('bell');
    const pos = this.cfg.focus.clone().add(new THREE.Vector3(0, 0.85, 0));
    fx.hearts(this.scene, pos, 4);
    if (this.job) {
      this.focusBuffT = 5.0;
      this.floatAt(pos, '🙌 隔空默契击掌 · 5秒指针减速！', 'good');
    } else {
      this.floatAt(pos, '🔔 叮铃！向房主招手催单~', 'coin');
    }
    this.renderPanel();
  }

  // ——— 房间同步 ———
  onRoom(e) {
    if (e.type === 'closed') {
      if (!this.hostOver) {
        ui.toast(`房主离开了，${this.cfg.roomTitle}结束`, { kind: 'warn' });
        this.hostOver = true;
        if (this.state === 'play') this.finish();
      }
      return;
    }
    const host = e.state.host;
    if (host.phase === 'over' && !this.hostOver) { this.hostOver = true; if (this.state === 'play') this.finish(); }
    for (const id of host.done || []) this.doneIds.add(id);
    // 正在处理的活被房主撤掉（客人离开、房主自己交付）时放下
    if (this.job && !(host.jobs || []).some((j) => j.id === this.job.id)) { this.dropJob(); ui.toast(`这一份${this.cfg.unit}房主已经处理了`); }
    this.pickJob();
    this.renderPanel();
  }
  pending() {
    const host = this.room.state?.host;
    if (!host) return [];
    const submitted = new Set([...this.doneIds, ...this.packs.map((p) => p.id), ...(this.room.state.results || []).map((r) => r.id)]);
    return (host.jobs || []).filter((j) => !submitted.has(j.id));
  }
  pickJob() {
    if (this.job || !this.playing) return false;
    const next = this.pending()[0];
    if (!next) return false;
    this.job = next; this.step = 0; this.stepT = 0;
    this.result = this.newResult(next);
    this.startJob(next);
    if (this.prepStamps > 0 && this.stepInfo.length >= 2) {
      this.prepStamps--;
      for (let i = 0; i < 2; i++) {
        const sid = this.stepInfo[i].id;
        this.onSkipStep?.(sid);
        this.result.steps[sid] = 1.0;
      }
      this.step = 2;
      this.onStepEnter?.(this.stepInfo[this.step]?.id);
      this.floatAt(this.cfg.focus.clone().add(new THREE.Vector3(0, 1.1, 0.3)), '⚡极速备料生效 · 直跳前2步完美!', 'good');
      fx.sparkle(this.scene, this.cfg.focus, 10, ['#ffe27a', '#38d9c0', '#ffffff']);
    }
    audio.sfx('bell');
    return true;
  }
  dropJob() {
    this.job = null;
    this.clearJob();
  }
  clearGroup(g) { while (g.children.length) { const c = g.children[0]; g.remove(c); disposeSceneResources(c); } }

  // ——— 步骤推进 ———
  press(key) {
    const info = this.stepInfo[this.step];
    if (!this.job || !this.playing || !info) return;
    this.handleKey(info.id, key);
  }
  finishStep(score) {
    const cur = this.stepInfo[this.step];
    if (!cur) return;
    const id = cur.id;
    this.result.steps[id] = score;
    const label = score >= 1 ? '完美' : score >= 0.6 ? '不错' : '凑合';
    this.floatAt(this.cfg.focus.clone().add(new THREE.Vector3(0, 0.9, 0.3)), `${cur.name} · ${label}`, score >= 0.6 ? 'good' : 'coin');
    this.step++; this.stepT = 0;
    this.onStepEnter?.(this.stepInfo[this.step]?.id);
    if (this.step >= this.stepInfo.length) this.submit();
    else this.renderPanel();
  }
  async submit() {
    const result = this.result, job = this.job;
    const avg = this.stepInfo.reduce((s, x) => s + (result.steps[x.id] || 0), 0) / Math.max(1, this.stepInfo.length);
    this.packStreak = avg >= 0.85 ? (this.packStreak || 0) + 1 : 0;
    const streakBonus = this.packStreak >= 2 ? Math.min(12, this.packStreak * 3) : 0;
    const pts = this.points(result.steps) + streakBonus;
    this.packs.push({ id: job.id, pts, steps: { ...result.steps } });
    this.addScore(pts);
    fx.sparkle(this.scene, this.cfg.focus.clone().add(new THREE.Vector3(0, 0.2, 0)), 14, ['#ff8fb1', '#ffe27a', '#ffffff', '#9fe0c5']);
    if (pts >= 28 || this.packStreak >= 2) fx.hearts(this.scene, this.cfg.focus.clone().add(new THREE.Vector3(0, 0.5, 0)), 5);
    audio.sfx('serve');
    this.floatAt(this.cfg.focus.clone().add(new THREE.Vector3(0, 1.3, 0)), `🎁 交给房主 +${pts}${this.packStreak >= 2 ? ` (✨连携×${this.packStreak})` : ''}`, 'coin big');
    try { await this.room.submit(result); }
    catch (e) { ui.toast(e.message || `没交上，房主可能已处理这份${this.cfg.unit}`, { kind: 'warn' }); }
    await wait(0.5);
    if (this.dead) return;
    this.dropJob();
    this.pickJob();
    this.renderPanel();
  }
  // 两人共用的搭档技能（花店金剪、面包房水雾）：请房主在他的设备上执行，共享冷却
  async useAbility() {
    if (!this.playing || (this.room.state?.host?.shearsCd || 0) > 0) { audio.sfx('error'); return; }
    try { await this.room.shears(); audio.sfx('harvest'); ui.toast(this.cfg.abilityToast); }
    catch (e) { ui.toast(e.message || '还在冷却', { kind: 'warn' }); }
    this.renderPanel();
  }

  // ——— 界面 ———
  btn(label, key, extra = {}) {
    const { class: extraCls = '', ...rest } = extra;
    const cls = extraCls && extraCls !== 'bento-tile' ? `btn sm fpk-act bento-tile ${extraCls}` : 'btn sm fpk-act bento-tile';
    return h('button', { type: 'button', class: cls, 'data-fpk-act': key, onclick: () => this.press(key), ...rest }, label);
  }
  renderPanel() {
    if (!this.panelEl) return;
    const host = this.room.state?.host;
    const waiting = this.pending().length - (this.job ? 1 : 0);
    this.queueEl.textContent = `传送筐 ${Math.max(0, waiting)} 份待处理`;
    if (this.prepBtn) {
      this.prepBtn.textContent = this.job
        ? `⚡极速签 ×${this.prepStamps}`
        : (this.prepStamps >= 2 ? '⚡备料 2/2' : `⚡备料 ${this.prepStamps}/2`);
      this.prepBtn.disabled = !this.playing || (!!this.job && this.prepStamps <= 0);
    }
    if (this.bellBtn) {
      this.bellBtn.textContent = this.focusBuffT > 0 ? `🙌默契 ${Math.ceil(this.focusBuffT)}s` : (this.job ? '🙌击掌' : '🔔叮铃');
      this.bellBtn.disabled = !this.playing || this.bellCd > 0;
    }
    if (this.streakEl) {
      this.streakEl.hidden = (this.packStreak || 0) < 2;
      if (this.packStreak >= 2) this.streakEl.textContent = `✨连携×${this.packStreak}`;
    }
    const cd = Math.ceil(host?.shearsCd || 0);
    this.shearsBtn.disabled = !this.playing || cd > 0;
    this.shearsBtn.textContent = cd > 0 ? `${this.cfg.abilityCd} 冷却${cd}s` : this.cfg.ability;
    const headDisFocused = [this.prepBtn, this.bellBtn, this.shearsBtn].some((b) => b && document.activeElement === b && b.disabled);
    this.waitEl.hidden = !!this.job || this.state !== 'play';
    this.panelEl.classList.toggle('idle', !this.job);
    if (!this.job) {
      const hadActFocus = this.actionsEl.contains(document.activeElement);
      this.jobEl.replaceChildren(h('span', { class: 'fpk-empty bento-row-card' }, `${this.cfg.emptyText}（可按 P 提前备料攒⚡极速签）`));
      this.hintEl.textContent = ''; this.actionsEl.replaceChildren(); this.meterEl.hidden = true;
      for (const el of this.stepsEl.children) el.className = 'fpk-step bento-tile';
      if ((hadActFocus || headDisFocused) && this.playing && ui.modals === 0) {
        ([this.prepBtn, this.bellBtn, this.shearsBtn].find((b) => b && !b.disabled))?.focus?.({ preventScroll: true });
      }
      return;
    }
    this.jobEl.replaceChildren(...this.jobLine(this.job));
    [...this.stepsEl.children].forEach((el, i) => { el.className = 'fpk-step bento-tile' + (i < this.step ? ' done' : i === this.step ? ' on' : ''); });
    const info = this.stepInfo[this.step];
    if (!info) {
      this.hintEl.textContent = '✨ 已完成全部工序，正在送往房主柜台…';
      this.actionsEl.replaceChildren();
      this.meterEl.hidden = true;
      return;
    }
    this.hintEl.textContent = `${this.step + 1}/${this.stepInfo.length} ${info.name}：${info.hint}`;
    const meter = this.meterFor(info.id);
    this.meterEl.hidden = !meter;
    if (meter) this.meterEl.querySelector('.fpk-zone').style.cssText = `left:${meter.zone[0] * 100}%;width:${(meter.zone[1] - meter.zone[0]) * 100}%`;
    const activeAct = this.actionsEl.contains(document.activeElement) ? document.activeElement?.getAttribute?.('data-fpk-act') : null;
    this.actionsEl.replaceChildren(...this.actionsFor(info.id));
    if ((activeAct || headDisFocused) && ui.modals === 0) {
      const nextBtn = (activeAct && this.actionsEl.querySelector(`[data-fpk-act="${activeAct}"]:not(:disabled)`))
        || this.actionsEl.querySelector('button:not(:disabled)')
        || [this.prepBtn, this.bellBtn, this.shearsBtn].find((b) => b && !b.disabled);
      nextBtn?.focus?.({ preventScroll: true });
    }
  }

  // ——— 帧更新：计时跟房主走，不自己倒数 ———
  update(dt, time) {
    if (this.paused || this.dead) return;
    if (this.state === 'play') {
      if (this.hostOver) { this.finish(); return; }
      this.elapsed += dt;
      if (this.bellCd > 0) this.bellCd = Math.max(0, this.bellCd - dt);
      if (this.focusBuffT > 0) this.focusBuffT = Math.max(0, this.focusBuffT - dt);
      const host = this.room.state?.host;
      const left = Number(host?.time) || 0;
      if (left > (this.maxTime || 90)) this.maxTime = left;
      this.timerFill.style.transform = `scaleX(${Math.max(0, Math.min(1, left / (this.maxTime || 90)))})`;
      this.timerNum.textContent = Math.ceil(left);
      if (!this.job && !this.pickJob()) this.renderPanel();
    }
    this.updateCameraBreath(dt);
    this.tick(dt, time);
  }
  updateCameraBreath(dt) {
    if (!this.camera || !this.camBasePos) return;
    const zoom = this.focusBuffT > 0 ? -0.22 : (this.job ? -0.1 : 0);
    const tx = this.camBasePos.x + Math.sin(this.elapsed * 0.9) * 0.06;
    const ty = this.camBasePos.y + Math.cos(this.elapsed * 0.7) * 0.04 + zoom * 0.4;
    const tz = this.camBasePos.z + zoom;
    const k = Math.min(1, dt * 4);
    this.camera.position.x += (tx - this.camera.position.x) * k;
    this.camera.position.y += (ty - this.camera.position.y) * k;
    this.camera.position.z += (tz - this.camera.position.z) * k;
  }
  tick(dt) {
    if (!this.job || this.state !== 'play') return;
    const speedMul = this.focusBuffT > 0 ? 0.8 : 1;
    this.stepT += dt * speedMul;
    const id = this.stepInfo[this.step]?.id;
    const meter = this.meterFor(id);
    if (meter) this.meterFill.style.left = `${pingPong(this.stepT, meter.speed) * 100}%`;
    this.tickStep(id, dt);
  }

  // ——— 结算：只给搭档自己的营业额，不推进店铺关卡与纪录 ———
  async finish() {
    if (this.state === 'over' || this.dead) return;
    this.state = 'over';
    this.dropJob();
    const total = Math.round(this.score);
    addCoins(total, 'game');
    // 搭档端处理满 3 份时也有机会拿到本店的普通特殊物品
    const craft = rollCraftDrops(S, { shop: this.id, partner: true, packs: this.packs.length });
    const materials = craftDropLines(S, craft);
    stat(this.cfg.statKey);
    flushSave();
    audio.sfx('bell');
    await wait(0.6);
    if (this.dead) return;
    const n = this.packs.length;
    const avg = (k) => n ? Math.round(this.packs.reduce((s, p) => s + p.steps[k], 0) / n * 100) : 0;
    const sum = this.room.state?.host?.summary;
    const lines = [
      [`${this.cfg.roomTitle.replace('联机', '')}${this.cfg.unit}`, `${n} 份`],
      ['五步完成度', this.stepInfo.map((s) => `${s.name}${avg(s.id)}%`).join(' · ')],
      [`${this.cfg.roomTitle.replace('联机', '')}营业额`, total],
    ];
    lines.push(...materials);
    if (sum) lines.push(['房主那边', `经你处理交付 ${sum.packs} 份 · 加成 +${sum.bonus}`]);
    void this.room.leave();
    const choice = await ui.resultPanel({ title: n ? `${this.cfg.roomTitle.replace('联机', '')}完成！` : `这局没接到${this.cfg.unit}`, stars: 0, record: false, lv: this.lv, mult: 1, bonus: { ...this.bonus, pct: 0, n: 0 }, total, lines, ribbon: this.cfg.roomTitle, next: false, again: false });
    this.resolve(choice === 'again' ? 'exit' : choice);
  }
  onExit() {
    void this.room.leave();
    super.onExit();
  }
}
