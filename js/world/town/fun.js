// 小镇休闲互动装置与玩法面板（由 js/live/fun.js 门面装配调用）
import { cbox, cyl, sph, group, glow } from '../../core/kit.js';
import { S, bus, save, addCoins, stat } from '../../core/state.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { CROPS, DECO } from '../../data.js';
import { audio } from '../../core/audio.js';
import { fx } from '../../core/fx.js';
import { h, squashPulse } from '../../core/util.js';
import { coinIco } from '../../core/icons.js';
import { dailyFunKey } from '../../shared/momo-fortune.js';
import { openShroomCourse } from '../../ui/shroom-panel.js';

const SPARKLE_CAPSULE = Object.freeze(['#ffd76a', '#ff9fbd', '#ffffff', '#7fc4f5']);
const SPARKLE_BOTTLE = Object.freeze(['#bfeee0', '#ffffff', '#ffe27a']);
const SPARKLE_BUTTERFLY = Object.freeze(['#ff9fbd', '#7fd3ee', '#ffe27a', '#ffffff']);
const SPARKLE_SHELL = Object.freeze(['#ffc2d6', '#c9b6f2', '#ffffff']);
const SPARKLE_STAR = Object.freeze(['#ffe27a', '#ff9fbd', '#7fd3ee', '#ffffff']);
const _watchPalette = ['#ff9fbd', '#ffffff'];
// 模块级预分配运动学算子（每帧热路径零 GC 复用）
const _kin = { vx: 0, vz: 0, bank: 0, pitch: 0, flap: 0, p0: 0, p1: 0, r0: 0, r1: 0 };
const activeClosest = (sel) => globalThis.document?.activeElement?.closest?.(sel);
const focusIn = (root, sel) => root.querySelector?.(sel)?.focus?.({ preventScroll: true });

export function installTownFun(ctx) {
  const {
    town, ui, put, here, attachFunRowKeys, mountPetStage,
    ns, SHORE, CAPSULE_PRICE, CAPSULE_MAX, today, usedToday, paint,
    flushSave, spend, seedIco, decorIcon, gameDayNo,
    hasDailyMomoPet, markMomoPet, drawDailyFortune, completeStarWish, gameClockHour,
    capsuleMachine, bounceShroom, fortuneTube, bottle,
    PET_SPOTS, PET_STYLES, petBook, petReply, petHabitNote,
    MOMO_SKILL_GUIDE, MOMO_SYNERGY, MOMO_TRAINING, momoGuideBook, momoSkillTip,
    CAPSULE_POOLS, CAPSULE_SEEING, CAPSULE_THEMES, capsuleBook, capsuleRoll, noteCapsuleResult,
    FORTUNE_TONE, fortuneBook, fortuneExtraForDay, fortuneTodayNotes,
    LETTERS, LETTER_REPLIES, bottleBook, bottleLetterFor, bottleSkinFor, bottleSeedWhy,
    BUTTERFLY_SPECIES, butterflySpeciesFor, butterflyBook, butterflySeedsHint, butterflyObserve,
    SHELL_SHAPES, SHELL_LISTEN, shellBook, shellForDay,
    WISH_OPTIONS, starConstellationFor, starBook, starEchoLine,
  } = ctx;

  // 大喵应援手册：六店技能效果/时机/变体/接力窗口 + 三十秒示范；只做说明，不改对局数值。
  const momoGuidePanel = (opts = {}) => {
    const body = attachFunRowKeys(h('div', { class: 'fun-momo' }));
    let modal;
    const paintPanel = () => {
      const book = momoGuideBook(S);
      const prevScroll = body.scrollTop || 0;
      const focusedGuide = activeClosest('[data-momo-guide]')?.getAttribute('data-momo-guide') || '';
      const hadTrainingFocus = !!activeClosest('[data-momo-training]');
      paint(body,
        h('em', { class: 'bento-stat-bar' }, '大喵应援手册 · 六店技能'),
        h('p', { class: 'fun-note' }, '在六店忙碌时按 G 就能请大喵出手帮忙；翻翻手账，记下每家店最合拍的时机吧。'),
        h('div', { class: 'fun-momo-list' }, MOMO_SKILL_GUIDE.map((entry) => {
          const toggleSeen = () => {
            const now = momoGuideBook(S);
            if (!now.seen.includes(entry.shop)) now.seen.push(entry.shop);
            save(); audio.sfx('tab'); paintPanel();
          };
          return h('div', {
            class: 'fun-momo-card bento-row-card' + (book.seen.includes(entry.shop) ? ' on' : ''),
            'data-momo-guide': entry.shop, role: 'button', tabindex: '0', 'aria-pressed': String(book.seen.includes(entry.shop)),
            onclick: toggleSeen,
            onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSeen(); } },
          },
          h('b', {}, entry.name, h('span', { class: 'tag' }, entry.variant === 'guard' ? '保护型' : '效率型')),
          h('p', {}, entry.effect),
          h('p', {}, h('span', {}, '时机：'), entry.bestTiming),
          h('small', {}, entry.synergy));
        })),
        h('p', { class: 'fun-note' }, momoSkillTip('cafe', S)),
        h('div', { class: 'fun-momo-synergy bento-row-card' }, h('b', {}, '接力协同'), h('p', {}, MOMO_SYNERGY.window), h('p', {}, MOMO_SYNERGY.rule)),
        h('div', { class: 'fun-momo-training bento-row-card' }, h('b', {}, '三十秒小口诀（随时翻阅）'), ...MOMO_TRAINING.map((step) => h('p', {}, `第 ${step.step} 步：${step.text}`))),
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-momo-training': '',
          onclick: () => { momoGuideBook(S).trained += 1; save(); audio.sfx('tab'); town.momo?.setPose?.('cheer', 1.8); ui.toast('示范步骤记进手册了：下一次进店照着做。'); paintPanel(); },
        }, '标记我练过一次'),
        h('p', { class: 'fun-note' }, `练过 ${momoGuideBook(S).trained} 次 · 已读 ${momoGuideBook(S).seen.length}/${MOMO_SKILL_GUIDE.length} 家`),
        h('p', { class: 'fun-note' }, '小贴士：手册仅供店外温习（店外未接入对局结算），进店按 G 即可唤醒大喵应援。'),
      );
      body.scrollTop = prevScroll;
      if (focusedGuide) focusIn(body, `[data-momo-guide="${focusedGuide}"]`);
      else if (hadTrainingFocus) focusIn(body, '[data-momo-training]');
    };
    paintPanel();
    modal = ui.modal(body, { ribbon: '大喵应援手册', cls: 'live-modal', onBack: opts.onBack, backLabel: opts.backLabel });
    return modal;
  };

  // 摸摸面板：3D 大喵模型直接触摸互动（轻抚=轻扫，点按/停留=停留；触碰头顶/下巴/后背触发对应部位反应）
  const petPanel = (opts = {}) => {
    const backOpts = (!opts.onBack && ui._pendingModalBack) ? { ...ui._pendingModalBack, ...opts } : { ...opts };
    if (ui._pendingModalBack) ui._pendingModalBack = null;
    const body = attachFunRowKeys(h('div', { class: 'fun-pet' }));
    const owner = S;
    const active = () => S === owner && body.isConnected !== false && !modal?.veil?._closed;
    const stageWrap = h('div', { class: 'fun-pet-stage', 'data-pet-stage': '' });
    const canvas = h('canvas', { class: 'fun-pet-canvas', 'aria-label': '大喵 3D 互动模型' });
    const heartsLayer = h('div', { class: 'fun-pet-hearts' });
    const bubbleEl = h('div', { class: 'fun-pet-bubble', 'data-pet-bubble': '', role: 'status' });
    const infoCol = h('div', { class: 'fun-pet-side' });
    const memo = h('div', { class: 'fun-pet-memo', hidden: true });
    const notes = h('button', { type: 'button', class: 'btn alt sm', 'data-pet-notes': '',
      'aria-expanded': 'false', onclick: () => {
        memo.hidden = !memo.hidden;
        notes.setAttribute('aria-expanded', String(!memo.hidden));
        notes.textContent = memo.hidden ? '最近小记' : '收起小记';
        if (!memo.hidden) memo.scrollIntoView({ block: 'nearest' });
      },
    }, '最近小记');
    let modal, stage = null;

    const spawnStageHeart = (clientX, clientY, spotId) => {
      const rect = stageWrap.getBoundingClientRect();
      const x = clientX ? Math.max(24, Math.min(rect.width - 24, clientX - rect.left)) : rect.width * 0.5;
      const y = clientY ? Math.max(24, Math.min(rect.height - 24, clientY - rect.top)) : rect.height * (spotId === 'head' ? 0.28 : spotId === 'chin' ? 0.5 : 0.68);
      for (let i = 0; i < 3; i++) {
        const el = h('span', {
          class: 'fun-pet-heart',
          style: { left: `${x + (i - 1) * 14}px`, top: `${y - i * 6}px`, animationDelay: `${i * 0.06}s` },
        }, i === 1 ? '💖' : '💗');
        heartsLayer.append(el);
        setTimeout(() => el.remove(), 900);
      }
    };

    const doPet = (spotId, styleId, clientX = 0, clientY = 0) => {
      if (!active()) return;
      const now = petBook(S);
      if (spotId && PET_SPOTS.some((s) => s.id === spotId)) now.spot = spotId;
      if (styleId && PET_STYLES.some((s) => s.id === styleId)) now.style = styleId;
      if (!hasDailyMomoPet(S)) markMomoPet(S);
      const info = petReply(S, { spot: now.spot, style: now.style, cloak: S.momoCloak });
      now.habits.push({ spot: now.spot, style: now.style, day: dailyFunKey(S), at: Date.now() });
      now.counts[PET_SPOTS.findIndex((spot) => spot.id === now.spot)] += 1;
      now.memos.push({ text: `${info.spot.name}·${info.style.name}：${info.text}`, day: dailyFunKey(S) });
      if (now.memos.length > 10) now.memos.shift();
      save();
      audio.sfx('success');
      const pose = now.style === 'stay' || now.spot === 'chin' ? 'sleep' : 'cheer';
      stage?.react(pose);
      spawnStageHeart(clientX, clientY, now.spot);
      const mPos = town.momo.root.position;
      town.face(mPos.x, mPos.z); town.act('cheer', 0.8);
      town.momo?.setPose?.(pose, 2.2);
      if (pose === 'cheer') town.momo?.emote?.('heart'); // 被摸得开心冒爱心（睡姿自带 Zzz）
      if (town.momo?.root) squashPulse(town.momo.root, 0.14, 0.28);
      fx.hearts(town.scene, here(mPos.x, mPos.z, 1.3), 6);
      render();
    };

    const choose = (field, id) => {
      if (!active()) return;
      petBook(S)[field] = id;
      audio.sfx('tab');
      render();
    };
    const cycle = h('button', { type: 'button', class: 'fun-chip', 'data-pet-cycle': '',
      onclick: () => {
        if (!active()) return;
        const index = PET_SPOTS.findIndex(spot => spot.id === petBook(S).spot);
        choose('spot', PET_SPOTS[(index + 1) % PET_SPOTS.length].id);
      },
    });
    const methods = PET_STYLES.map(style => h('button', { type: 'button', class: 'fun-chip',
      'data-pet-style': style.id, onclick: () => choose('style', style.id),
    }, style.name));
    const pet = h('button', { type: 'button', class: 'btn sm fun-pet-do', 'data-pet-do': '',
      onclick: () => {
        if (!active()) return;
        const book = petBook(S);
        doPet(book.spot, book.style);
      },
    }, '摸摸看');
    const choices = h('div', { class: 'fun-pet-row fun-pet-quick', role: 'group',
      'aria-label': '切换部位、选择手法，再摸摸大喵' }, cycle, ...methods, pet);

    // 直接触摸在抬指或轻扫时结算。键盘和辅助点击先选部位，再由“摸摸看”执行。
    const zoneEls = PET_SPOTS.map((spot) => h('button', {
      type: 'button', class: `fun-pet-zone zone-${spot.id}`, 'data-pet-spot': spot.id, 'aria-label': `选择大喵的${spot.name}`,
      onclick: (e) => { if (!e.detail) choose('spot', spot.id); },
      onkeydown: (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        const idx = zoneEls.indexOf(e.currentTarget);
        if (idx < 0) return;
        e.preventDefault(); audio.sfx('tab');
        const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        zoneEls[(idx + step + zoneEls.length) % zoneEls.length]?.focus({ preventScroll: true });
      },
    }));

    let ptrDown = false, ptrId = null, startX = 0, startY = 0, activeSpot = 'head', swept = false;
    const spotAtPointer = (e) => {
      const hit = e.target?.closest?.('[data-pet-spot]');
      if (hit) return hit.dataset.petSpot;
      const rect = stageWrap.getBoundingClientRect();
      const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
      return ry < 0.44 ? 'head' : ry < 0.66 ? 'chin' : 'back';
    };
    stageWrap.addEventListener('pointerdown', (e) => {
      if (!active() || ptrDown || !e.isPrimary || e.button !== 0) return;
      ptrDown = true; ptrId = e.pointerId; startX = e.clientX; startY = e.clientY; swept = false;
      activeSpot = spotAtPointer(e);
      try { stageWrap.setPointerCapture(e.pointerId); } catch { /* 忽略合成事件异常 */ }
    });
    stageWrap.addEventListener('pointermove', (e) => {
      const rect = stageWrap.getBoundingClientRect();
      if (rect.width > 0) {
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        stage?.setTargetYaw(Math.max(-0.65, Math.min(0.65, 0.18 + nx * 0.55)));
      }
      if (!ptrDown || e.pointerId !== ptrId) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) >= 12 && !swept) {
        swept = true;
        doPet(activeSpot, 'sweep', e.clientX, e.clientY);
      }
    });
    const endPointer = (e) => {
      if (!ptrDown || (ptrId !== null && e.pointerId !== ptrId)) return;
      ptrDown = false; ptrId = null; stage?.setTargetYaw(0.18);
      if (!swept) doPet(activeSpot, 'stay', e.clientX, e.clientY);
    };
    stageWrap.addEventListener('pointerup', endPointer);
    const cancelPointer = (e) => {
      if (e.pointerId !== ptrId) return;
      ptrDown = false; ptrId = null;
      stage?.setTargetYaw(0.18);
    };
    stageWrap.addEventListener('pointercancel', cancelPointer);
    stageWrap.addEventListener('lostpointercapture', cancelPointer);

    stageWrap.append(canvas, ...zoneEls, heartsLayer, h('span', { class: 'fun-pet-stage-tip' }, '点按或轻扫，也可用右侧按钮'));
    stage = mountPetStage(stageWrap, canvas);

    const render = () => {
      const focused = globalThis.document?.activeElement;
      const restore = choices.contains?.(focused) ? focused : null;
      const hadGuideFocus = infoCol.contains?.(focused);
      const book = petBook(S);
      const info = petReply(S, { spot: book.spot, style: book.style, cloak: S.momoCloak });
      const petted = hasDailyMomoPet(S);
      notes.hidden = !book.memos.length;
      paint(memo, ...book.memos.slice().reverse().map(entry => h('p', {}, entry.text)));
      zoneEls.forEach((btn, idx) => {
        const on = (btn.dataset?.petSpot || PET_SPOTS[idx]?.id) === book.spot;
        btn.classList?.toggle('on', on);
        btn.setAttribute?.('aria-pressed', String(on));
      });
      cycle.textContent = info.spot.name + ' ↻';
      cycle.setAttribute('aria-label', '切换部位，当前是' + info.spot.name);
      pet.setAttribute('aria-label', '摸摸看，' + info.style.name + ' · ' + info.spot.name);
      methods.forEach(btn => {
        const selected = btn.dataset.petStyle === book.style;
        btn.classList.toggle('on', selected);
        btn.setAttribute('aria-pressed', String(selected));
      });
      paint(bubbleEl, h('b', {}, `${info.spot.name} · ${info.style.name}`), h('span', {}, info.text));
      paint(infoCol,
        h('em', { class: 'fun-pet-status bento-stat-bar' }, petted ? '✨ 今天的开工打气已经收到了' : '✨ 第一次摸摸：今天每局开工应援 +35'),
        bubbleEl, choices,
        h('p', { class: 'fun-pet-line' }, info.busyLine),
        h('p', { class: 'fun-pet-note' }, petHabitNote(S)),
        h('p', { class: 'fun-pet-note' }, petted ? '下一次打气：镇历新的一天（明天）' : '下一次打气：直接摸摸大喵即可'),
        h('div', { class: 'fun-pet-foot' },
          h('button', { type: 'button', class: 'btn alt sm', 'data-pet-guide': '', onclick: () => { audio.init(); audio.sfx('click'); modal.close(true); ui.withBack(() => petPanel({ ...backOpts, focusSelector: '[data-pet-guide]' }), '摸摸大喵', () => momoGuidePanel()); } }, '📖 大喵应援手册'), notes),
        memo,
      );
      if (!stageWrap.parentNode) paint(body, stageWrap, infoCol);
      if (restore) restore.focus({ preventScroll: true });
      else if (hadGuideFocus) focusIn(infoCol, '[data-pet-guide]');
    };
    render();
    modal = ui.modal(body, { ribbon: '摸摸大喵', cls: 'live-modal fun-pet-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel, onClose: () => stage?.cleanup() });
    if (backOpts.focusSelector) focusIn(body, backOpts.focusSelector);
    return modal;
  };

  // 随行大喵每天第一次摸摸，为之后每局提供少量初始应援值；附近其他操作优先。
  town.inter.push({ id: 'momoPet', prio: -2.5,
    get x() { return town.momo.root.position.x; }, get z() { return town.momo.root.position.z; },
    get r() { return !town.photoOn && !town.decor.active && !town.homeInteractions?.bedState && !town.homeInteractions?.seated
      && Math.abs(town.momo.root.position.y - town.pos.y) < 0.7 && !hasDailyMomoPet(S) ? 1.9 : 0; },
    label: '摸摸大喵',
    sub: '今天每局初始应援值 +35',
    act: () => {
      if (town.frozen || town.lock > 0 || town.decor.active || town.photoOn || town.homeInteractions?.bedState || town.homeInteractions?.seated) return;
      if (!markMomoPet(S)) return;
      const mPos = town.momo.root.position;
      flushSave(); town.face(mPos.x, mPos.z); town.act('cheer', 0.7);
      town.momo?.setPose?.('cheer', 2.2); town.momo?.emote?.('heart');
      if (town.momo?.root) squashPulse(town.momo.root, 0.15, 0.3);
      fx.hearts(town.scene, here(mPos.x, mPos.z, 1.3), 4); audio.sfx('pop');
      ui.toast('大喵蹭了蹭你的手：今天每局开工应援值 +35！');
      petPanel();
    },
  });

  // —— 扭蛋机 ——
  const C = { x: 26, z: -8 };
  const cap = put(capsuleMachine(), C.x, C.z, -0.5, 0.7);
  let rolling = false, refreshCapsulePanel = null, capSway = 0, shSway = 0, ftSway = 0, wishBoost = 0;
  const capsuleIcon = (result) => (result.kind === 'seeds' ? seedIco(result.cropId) : result.kind === 'decor' ? decorIcon(result.decorId) : coinIco());
  // 真正扣费与发放都在这里：结果由 capsuleRoll 确定性给出，落档只存结果。
  const drawCapsule = () => {
    const f = today();
    if (rolling) return null;
    if (f.capsule >= CAPSULE_MAX) { ui.toast('今天的扭蛋转完啦，明天再来'); audio.sfx('error'); return null; }
    if (!spend(CAPSULE_PRICE)) return null;
    const source = S;
    const pool = capsuleBook(S).pool;
    const result = capsuleRoll({ day: Number.isSafeInteger(S.gday) ? S.gday : 0, times: f.capsule, pool });
    f.capsule++;
    if (result.kind === 'coins' || result.kind === 'big') addCoins(result.amount, 'fun');
    else if (result.kind === 'seeds') { S.seeds[result.cropId] = (S.seeds[result.cropId] || 0) + result.count; bus.emit('seed', S.seed); }
    else { S.decor[result.decorId] = (S.decor[result.decorId] || 0) + 1; bus.emit('decorChanged'); }
    noteCapsuleResult(S, result);
    stat('capsules');
    flushSave();
    rolling = true; cap.userData.shake = 1; capSway = 1; squashPulse(cap, 0.16, 0.34, 1.25); town.act('work', 1.1); town.face(C.x, C.z);
    for (let i = 0; i < 6; i++) setTimeout(() => { if (S === source) audio.sfx('pop', i); }, i * 130);
    setTimeout(() => {
      rolling = false;
      if (S !== source) return;
      refreshCapsulePanel?.();
      const rare = result.kind === 'decor' || result.kind === 'big';
      audio.sfx(rare ? 'fanfare' : 'success');
      ui.toast(result.label, { icon: capsuleIcon(result), kind: rare ? 'live-reward' : '' });
      fx.sparkle(town.scene, here(C.x, C.z + 0.5, 0.6), 12, SPARKLE_CAPSULE);
      if (town.camMode === 'play' && !town.photoOn && !town.homeInteractions?.seated && !town.homeInteractions?.bedState) town.act('cheer', 0.7);
    }, 950);
    return result;
  };
  const capsulePanel = () => {
    const body = attachFunRowKeys(h('div', { class: 'fun-capsule' }));
    const source = S;
    let last = null, modal, confirming = false;
    const current = () => source === S && !modal?.veil._closed && body.isConnected;
    async function roll(pool, day, count, balance) {
      if (!current() || rolling || confirming) return;
      const left = CAPSULE_MAX - count;
      if (!LOCAL_PLAY && (left === 1 || balance < 2 * CAPSULE_PRICE)) {
        confirming = true;
        const title = left === 1 ? '用掉本镇日最后一次？' : '余额只够再转一次';
        const note = `${pool.name}花费 ${CAPSULE_PRICE} 噗灵。余额 ${balance}，扣费后剩 ${balance - CAPSULE_PRICE}，奖励另计。两池共用次数，按小镇日刷新。`;
        try {
          if (!await ui.confirm(title, note, '转一次', { focusCancel: true })) return;
        } finally { confirming = false; }
      }
      if (!current()) return;
      if (dailyFunKey(S) !== day || today().capsule !== count || capsuleBook(S).pool !== pool.id || (!LOCAL_PLAY && balance !== S.coins)) {
        render();
        return ui.toast('日期、余额或奖池有变化，请核对后再转。');
      }
      const result = drawCapsule();
      if (!result) return;
      last = { ...result, pool: pool.name };
      render();
    }
    const render = () => {
      const book = capsuleBook(S), f = today();
      const pool = CAPSULE_POOLS[book.pool];
      const left = Math.max(0, CAPSULE_MAX - f.capsule);
      const { day, capsule } = f;
      const balance = S.coins;
      const short = LOCAL_PLAY ? 0 : Math.max(0, CAPSULE_PRICE - balance);
      const total = Object.values(pool.weights).reduce((n, w) => n + w, 0);
      const price = LOCAL_PLAY ? '自由试玩 · 不扣噗灵' : `转一次 · ${CAPSULE_PRICE} 噗灵`;
      const action = rolling ? '转动中……' : short ? `还差 ${short} 噗灵` : price;
      const prevScroll = body.scrollTop || 0;
      const focusedPool = activeClosest('[data-capsule-pool]')?.getAttribute('data-capsule-pool') || '';
      const hadRollFocus = !!activeClosest('[data-capsule-roll]');
      paint(body,
        h('em', { class: 'bento-stat-bar' }, `本镇日剩 ${left} / ${CAPSULE_MAX} 次 · ${LOCAL_PLAY ? '自由试玩' : '余额 ' + balance + ' 噗灵'}`),
        h('p', { class: 'fun-capsule-note' }, '两池共用次数，按小镇日刷新。重复摆设也会收进仓库。'),
        h('div', { class: 'fun-pet-row' }, Object.values(CAPSULE_POOLS).map((entry) => h('button', {
          type: 'button', class: 'fun-chip' + (book.pool === entry.id ? ' on' : ''), 'aria-pressed': String(book.pool === entry.id), 'data-capsule-pool': entry.id,
          onclick: () => { if (!current() || confirming) return; capsuleBook(S).pool = entry.id; save(); audio.sfx('tab'); render(); },
        }, entry.name))),
        h('p', { class: 'fun-capsule-note' }, pool.name + '配比 · ' + pool.desc + ' · ✓ 已收集'),
        h('div', { class: 'fun-capsule-seeing', 'aria-label': '本池奖励配比，勾选表示已收集' }, CAPSULE_SEEING.map(entry =>
          h('span', { class: 'fun-capsule-see bento-tile' + (book.seen.includes(entry.id) ? ' on' : '') },
            h('b', {}, (book.seen.includes(entry.id) ? '✓ ' : '') + entry.name), h('strong', {}, Math.round(pool.weights[entry.id] * 100 / total) + '%'), h('i', {}, entry.desc)))),
        h('button', {
          type: 'button', class: 'btn gold fun-capsule-go', 'data-capsule-roll': '', disabled: left <= 0 || rolling || short > 0,
          onclick: () => roll(pool, day, capsule, balance),
        }, left <= 0 ? '本镇日次数用完了' : action),
        last && h('div', { class: 'fun-capsule-result bento-row-card', role: 'status' }, h('b', {}, last.label),
          h('p', {}, '上一次 · ' + last.pool + ' · 奖励已收好')),
        book.row.length > 0 ? h('div', { class: 'fun-capsule-row bento-row-card' }, h('b', {}, '扭到的摆设摆一排'), h('div', {}, book.row.map((id) => h('span', { class: 'fun-capsule-item' }, h('img', { src: decorIcon(id), alt: DECO[id]?.name || id }), h('i', {}, DECO[id]?.name || id))))) : null,
        h('div', { class: 'fun-capsule-themes' }, CAPSULE_THEMES.map((theme) => h('p', {}, h('b', {}, theme.name + '：'), theme.note))),
      );
      body.scrollTop = prevScroll;
      if (focusedPool) focusIn(body, `[data-capsule-pool="${focusedPool}"]`);
      else if (hadRollFocus) focusIn(body, `[data-capsule-roll]:not(:disabled), [data-capsule-pool="${book.pool}"]`);
    };
    render();
    const syncAfterRoll = () => { if (current()) render(); };
    refreshCapsulePanel = syncAfterRoll;
    modal = ui.modal(body, { ribbon: '软币扭蛋', cls: 'live-modal', onClose: () => { if (refreshCapsulePanel === syncAfterRoll) refreshCapsulePanel = null; } });
    return modal;
  };
  town.inter.push({ id: 'capsule', x: C.x - 0.4, z: C.z + 1.1, r: 1.9, label: () => `扭蛋机 · 转一次 (${CAPSULE_PRICE})`, sub: () => `今天还能转 ${Math.max(0, CAPSULE_MAX - today().capsule)} 次`, act: () => { capsulePanel(); } });

  // —— 弹弹蘑菇 ——
  const B = { x: 27, z: 14.2 };
  const sh = put(bounceShroom(), B.x, B.z, 0, 0.5);
  let jump = 0, jumps = 0;
  const doJump = () => {
    if (jump > 0) return;
    jump = 1; sh.userData.sq = 1; shSway = 1; squashPulse(sh, 0.24, 0.36, 1.25); town.lock = 0.9; town.moveTo = null; town.face(B.x, B.z);
    town.player.setPose('cheer');
    town.momo?.setPose?.('cheer', 1.2);
    audio.sfx('boing');
    stat('bounces');
    if (++jumps % 5 === 0) fx.confetti(town.scene, here(B.x, B.z, 2.4), 24);
  };
  const shroomPanel = () => openShroomCourse(ctx, doJump);
  town.inter.push({ id: 'shroom', x: B.x, z: B.z + 0.9, r: 1.6, label: '弹弹蘑菇 · 跳一下', sub: '踩上软绵绵的菌伞弹向空中', act: () => { doJump(); shroomPanel(); } });

  // —— 幸运签筒：每天一签 ——
  const F = { x: -18, z: 8.4 };
  const ft = put(fortuneTube(), F.x, F.z, 0.35, 1.0);
  // 抽签面板：摇一摇再揭签的仪式 + 签文库/今日小事/签册；经济仍由第一次抽签决定（+20 只发一次）。
  const fortunePanel = () => {
    const { first, level, text } = drawDailyFortune(S);
    if (first) { addCoins(20, 'fun'); stat('fortunes'); }
    flushSave();
    const extra = fortuneExtraForDay(S);
    const tone = FORTUNE_TONE[level] || '';
    const notes = fortuneTodayNotes(S);
    let revealed = !first, shaking = false;
    const body = attachFunRowKeys(h('div', { class: 'fortune fun-fortune' }));
    let modal;
    const render = () => {
      const hadFocus = body.contains?.(globalThis.document?.activeElement);
      const book = fortuneBook(S);
      const rows = [h('em', { class: 'bento-stat-bar' }, '今日运势'), h('h2', {}, level)];
      if (revealed) {
        rows.push(h('p', {}, text), h('p', { class: 'fun-fortune-tone' }, tone), h('p', { class: 'fun-fortune-entry' }, h('b', {}, '今天可以去：' + extra.entry), h('span', {}, extra.text)));
      } else {
        rows.push(
          h('p', {}, shaking ? '签筒在手里轻轻晃……' : '轻轻摇晃竹筒，听听今天会落出哪支好签。'),
          h('button', {
            type: 'button', class: 'btn gold', 'data-fortune-shake': '', disabled: shaking,
            onclick: () => {
              if (shaking) return;
              shaking = true; ftSway = 1; squashPulse(ft, 0.14, 0.28, 1.25); audio.sfx('step'); render();
              setTimeout(() => { shaking = false; revealed = true; audio.sfx('quest'); save(); render(); focusIn(body, '[data-fortune-keep]:not(:disabled), [data-fortune-change]:not(:disabled)'); }, 720);
            },
          }, shaking ? '摇动中……' : '摇一摇'),
        );
      }
      if (notes.length) rows.push(h('p', { class: 'fun-fortune-note' }, '今天已经发生：' + notes.join(' · ')));
      rows.push(h('div', { class: 'fun-fortune-actions' },
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-fortune-keep': '', disabled: !revealed || book.keeps.length >= 8,
          onclick: () => {
            fortuneBook(S).keeps.push({ level, text, extra: extra.entry, day: dailyFunKey(S) });
            save(); audio.sfx('success'); ui.toast('这一支留在签册里了'); render();
          },
        }, book.keeps.length >= 8 ? '签册满了' : '留这一支'),
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-fortune-change': '',
          onclick: () => { audio.init(); audio.sfx('tab'); ui.toast(first ? '香火钱找零 +20 噗灵（只发一次）' : '今天的签已经抽过了，明天再来换一支'); },
        }, first ? '香火钱 +20' : '已抽过')));
      rows.push(h('p', { class: 'fun-fortune-note' }, `有效期：镇历今日（${dailyFunKey(S)}），明天换新签；重复查看不重发奖励。`));
      if (book.keeps.length) rows.push(h('div', { class: 'fun-fortune-keeps bento-row-card' }, h('b', {}, '我的签册'), book.keeps.slice(-3).map((entry) => h('p', {}, `${entry.level} · ${entry.text.slice(0, 22)}…`))));
      paint(body, ...rows);
      if (hadFocus) focusIn(body, '[data-fortune-shake]:not(:disabled), [data-fortune-keep]:not(:disabled), [data-fortune-change]:not(:disabled)');
    };
    render();
    modal = ui.modal(body, { ribbon: '签', cls: 'live-modal' });
    return modal;
  };
  town.inter.push({ id: 'fortune', x: F.x + 0.5, z: F.z + 1.1, r: 1.9, label: () => (today().used.fortune ? '幸运签筒 · 看看今天的签' : '幸运签筒 · 抽今天的签'), act: () => {
    const source = S;
    ft.userData.sh = 1; ftSway = 1; squashPulse(ft, 0.14, 0.28, 1.25); town.act('work', 0.6); town.face(F.x, F.z);
    for (let k = 0; k < 4; k++) setTimeout(() => { if (S === source) audio.sfx('step'); }, k * 80);
    fortunePanel();
  } });

  // —— 漂流瓶：每天在岸边换个地方出现，捡一次 ——
  const bt = bottle();
  let spot = null;
  // 瓶中信面板：三封连成一条线的信、回信选择、纸条收藏与封口猜测；奖励仍在捡起时一次发完。
  const bottlePanel = ({ letter, skin, reward }) => {
    const book = bottleBook(S);
    const body = attachFunRowKeys(h('div', { class: 'fun-bottle' }));
    let replyMsg = null, modal;
    const paintPanel = () => {
      const kept = book.kept.includes(letter.id);
      const replied = book.replies.at(-1)?.id || '';
      const focusedReply = activeClosest('[data-bottle-reply]')?.getAttribute('data-bottle-reply') || '';
      const hadFocus = body.contains?.(globalThis.document?.activeElement);
      paint(body,
        h('em', { class: 'bento-stat-bar' }, `${letter.from} · ${skin.name}`),
        h('p', { class: 'fun-note' }, skin.guess),
        h('p', { class: 'fun-bottle-text' }, letter.text),
        h('p', { class: 'fun-note' }, bottleSeedWhy(letter, reward.crop.name)),
        h('p', { class: 'fun-note' }, `还塞着 ${reward.coins} 噗灵和一包${reward.crop.name}种子。`),
        h('div', { class: 'fun-pet-row' }, LETTER_REPLIES.map((reply) => h('button', {
          type: 'button', 'data-bottle-reply': reply.id, class: 'fun-chip' + (replied === reply.id ? ' on' : ''), 'aria-pressed': String(replied === reply.id),
          onclick: () => {
            const current = bottleBook(S);
            current.replies = current.replies.filter((entry) => entry.id !== reply.id);
            current.replies.push({ id: reply.id, letter: letter.id, day: dailyFunKey(S) });
            save();
            replyMsg = reply.id === 'ask' ? '你把问题写在回信的背面，折好放回瓶子。' : reply.id === 'thanks' ? '你在回信里写：种子我会种在向阳的那排。' : '你没有回信，只把那张纸折成小方块收进抽屉。';
            audio.sfx('tab');
            paintPanel();
          },
        }, reply.label))),
        replyMsg ? h('p', { class: 'fun-note' }, replyMsg) : null,
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-bottle-keep': '', disabled: kept,
          onclick: () => {
            if (bottleBook(S).kept.includes(letter.id)) return;
            bottleBook(S).kept.push(letter.id); save(); audio.sfx('success'); ui.toast('这张纸条收进手账了'); paintPanel();
          },
        }, kept ? '已收藏这张纸条' : '收藏这张纸条'),
        h('p', { class: 'fun-note' }, `收到的信：${book.letters.map((id) => LETTERS.find((entry) => entry.id === id)?.from || id).join(' / ')}`),
        h('p', { class: 'fun-note' }, letter.id === 'third' ? '第三封信的落款终于有了名字：阿澜。' : '按顺序捡，能把三封信连成一条线；之后按天轮换。'),
      );
      if (focusedReply) focusIn(body, `[data-bottle-reply="${focusedReply}"]`);
      else if (hadFocus) focusIn(body, 'button:not(:disabled)');
    };
    paintPanel();
    modal = ui.modal(body, { ribbon: '漂流瓶', cls: 'live-modal' });
    return modal;
  };
  const placeBottle = () => {
    const f = today();
    town.inter = town.inter.filter((i) => i.id !== 'bottle');
    if (f.used.bottle) { bt.visible = false; return; }
    const ok = SHORE.filter(([x, z]) => !town.blocked(x, z, 0.5));
    spot = (ok.length ? ok : SHORE)[(gameDayNo() * 5 + 1) % (ok.length || SHORE.length)];
    bt.position.set(spot[0], 0, spot[1]); bt.visible = true;
    town.inter.push({ id: 'bottle', x: spot[0], z: spot[1], r: 1.7, label: '岸边有个漂流瓶 · 捡起来', act: () => {
      const g = today();
      if (g.used.bottle) return;
      const day = gameDayNo();
      const book = bottleBook(S);
      const { letter } = bottleLetterFor(S, day);
      const skin = bottleSkinFor(day, book.count);
      book.count += 1;
      if (!book.letters.includes(letter.id)) book.letters.push(letter.id);
      book.skin = skin.id;
      const crops = CROPS.slice(0, 5);
      const c = crops[(day * 3 + 1) % crops.length];
      const n = [40, 60, 80][day % 3];
      g.used.bottle = 1;
      S.seeds[c.id] = (S.seeds[c.id] || 0) + 1; bus.emit('seed', S.seed);
      addCoins(n, 'fun'); stat('bottles');
      save();
      town.act('work', 0.6);
      audio.sfx('success');
      fx.sparkle(town.scene, here(spot[0], spot[1], 0.8), 10, SPARKLE_BOTTLE);
      bottlePanel({ letter, skin, reward: { coins: n, crop: c } });
      placeBottle();
    } });
  };
  bt.scale.setScalar(1.5);
  town.scene.add(bt);
  town.ticks.push(bt.userData.tick);
  placeBottle();
  bus.on('reset', placeBottle);
  bus.on('stateReplaced', placeBottle);
  bus.on('newDay', placeBottle);

  // —— 🦋 花丛扑彩蝶：每天在小镇花坛间翩翩起舞 ——
  const BUTTERFLY_SPOTS = [[-9.5, -5.2], [11.2, -5.4], [-12.5, 6.2], [13.5, 6.4]];
  const bfGroup = group();
  const wingL = cbox(0.22, 0.03, 0.28, glow('#ff9fbd', '#ffc2d6', 0.45, 1.5), -0.11, 0, 0, { r: 0.01, ...ns });
  const wingR = cbox(0.22, 0.03, 0.28, glow('#7fd3ee', '#bfe6ff', 0.45, 1.5), 0.11, 0, 0, { r: 0.01, ...ns });
  const bfBody = cbox(0.05, 0.05, 0.24, '#5b4252', 0, 0, 0, { r: 0.02, ...ns });
  wingL.add(cbox(0.08, 0.02, 0.12, glow('#ffe27a', '#ffffff', 0.5, 1.6), -0.05, 0.01, -0.12, { r: 0.01, ...ns }));
  wingR.add(cbox(0.08, 0.02, 0.12, glow('#ffe27a', '#ffffff', 0.5, 1.6), 0.05, 0.01, -0.12, { r: 0.01, ...ns }));
  bfGroup.add(wingL, wingR, bfBody);
  bfGroup.scale.setScalar(1.25);
  town.scene.add(bfGroup);
  let bfSpot = BUTTERFLY_SPOTS[0];
  // 扑蝶面板：当季物种、飞行习惯、可能花种；可扑（原奖励）也可只观察（观察卡，不占次数）。
  const butterflyPanel = () => {
    const day = gameDayNo(), species = butterflySpeciesFor(day);
    const body = attachFunRowKeys(h('div', { class: 'fun-butterfly' }));
    let msg = null, modal;
    const paintPanel = () => {
      const hadFocus = body.contains?.(globalThis.document?.activeElement);
      const book = butterflyBook(S);
      paint(body,
        h('em', { class: 'bento-stat-bar' }, `花丛边 · 今天遇到的是${species.name}`),
        h('p', { class: 'fun-note' }, `飞行习惯：${species.flight}`),
        h('p', { class: 'fun-note' }, butterflySeedsHint(species)),
        h('div', { class: 'fun-pet-row' },
          h('button', {
            type: 'button', class: 'btn gold', 'data-butterfly-catch': '', disabled: !!today().used.butterfly,
            onclick: () => {
              const g = today();
              if (g.used.butterfly) return;
              g.used.butterfly = 1;
              const pool = species.seedPool;
              const cropId = pool[(day * 3 + 1) % pool.length];
              S.seeds[cropId] = (S.seeds[cropId] || 0) + 1; bus.emit('seed', S.seed);
              addCoins(35, 'fun');
              butterflyBook(S).caught += 1;
              flushSave();
              town.face(bfSpot[0], bfSpot[1]); town.act('cheer', 0.75); audio.sfx('sparkle');
              fx.sparkle(town.scene, here(bfSpot[0], bfSpot[1], 1.1), 12, SPARKLE_BUTTERFLY);
              ui.toast(`🦋 彩蝶留下了晨露花礼：+35 噗灵 · ${CROPS.find((crop) => crop.id === cropId)?.name || cropId}种子 ×1`, { icon: seedIco(cropId), kind: 'live-reward' });
              msg = '轻轻扑到了，它绕了一圈又飞走了。';
              placeButterfly(); paintPanel();
            },
          }, today().used.butterfly ? '今天已经扑过了' : '轻轻扑蝶（+35 噗灵与花种）'),
          h('button', {
            type: 'button', class: 'btn alt sm', 'data-butterfly-watch': '',
            onclick: () => {
              const outcome = butterflyObserve(S, species.id);
              save(); audio.sfx('tab');
              _watchPalette[0] = species.color;
              fx.sparkle(town.scene, here(bfSpot[0], bfSpot[1], 1.1), 6, _watchPalette);
              msg = outcome?.fresh ? `观察卡收好了：${species.name}。` : '又看了一会儿，它换了条路线。';
              paintPanel();
            },
          }, '只观察（不占今天的次数）')),
        msg ? h('p', { class: 'fun-note' }, msg) : null,
        h('p', { class: 'fun-note' }, `观察卡 ${book.cards.length}/${BUTTERFLY_SPECIES.length} · 扑到 ${book.caught} 次 · 看过 ${book.watched} 次`),
        h('p', { class: 'fun-note' }, '扑蝶给晨露花礼；只观察不给奖励，但能留下蝶影观察卡。'),
      );
      if (hadFocus) focusIn(body, '[data-butterfly-catch]:not(:disabled), [data-butterfly-watch]:not(:disabled)');
    };
    paintPanel();
    modal = ui.modal(body, { ribbon: '花丛扑蝶', cls: 'live-modal' });
    return modal;
  };
  const placeButterfly = () => {
    town.inter = town.inter.filter((i) => i.id !== 'butterfly');
    if (usedToday().butterfly) { bfGroup.visible = false; return; }
    const ok = BUTTERFLY_SPOTS.filter(([x, z]) => !town.blocked(x, z, 0.4));
    bfSpot = (ok.length ? ok : BUTTERFLY_SPOTS)[(gameDayNo() * 3 + 2) % (ok.length || BUTTERFLY_SPOTS.length)];
    bfGroup.position.set(bfSpot[0], 0.95, bfSpot[1]);
    bfGroup.visible = true;
    town.inter.push({
      id: 'butterfly', x: bfSpot[0], z: bfSpot[1], r: 1.85,
      label: '🦋 花丛闪光彩蝶 · 轻轻扑蝶', sub: () => butterflySeedsHint(butterflySpeciesFor(gameDayNo())),
      act: () => { butterflyPanel(); },
    });
  };
  placeButterfly();
  bus.on('reset', placeButterfly);
  bus.on('stateReplaced', placeButterfly);
  bus.on('newDay', placeButterfly);

  // —— 🐚 海岸拾贝壳：每天在沙滩冲上岸的虹彩海螺 ——
  const SHELL_SPOTS = [[-22, 20.3], [8, 20.4], [-10, 20.5], [24, 20.2]];
  const shellGroup = group();
  const shellPearl = sph(0.06, glow('#ffffff', '#ffe27a', 0.6, 1.8), -0.04, 0.16, 0.04, ns);
  shellGroup.add(
    cyl(0.22, 0.28, 0.05, '#fbeed8', 0, 0, 0, { seg: 12, cast: false }),
    cbox(0.28, 0.16, 0.24, '#ffc2d6', 0, 0.06, 0, { r: 0.07 }),
    cbox(0.18, 0.14, 0.16, '#c9b6f2', 0.08, 0.14, 0, { r: 0.05 }),
    shellPearl,
  );
  shellGroup.scale.setScalar(1.35);
  town.scene.add(shellGroup);
  let shellSpot = SHELL_SPOTS[0];
  // 海螺面板：轮廓/位置/珍珠，可听潮声，也可以留下当纪念（不换币）。
  const shellPanel = (info) => {
    const body = attachFunRowKeys(h('div', { class: 'fun-shell' }));
    let chosen = '', modal;
    const paintPanel = () => {
      const hadFocus = body.contains?.(globalThis.document?.activeElement);
      const book = shellBook(S);
      const answered = Boolean(book.sold || chosen);
      paint(body,
        h('em', { class: 'bento-stat-bar' }, `今天捡到：${info.shape.name}（${info.shape.size}）`),
        h('p', { class: 'fun-note' }, info.shape.outline),
        h('p', { class: 'fun-note' }, `在${info.place}找到的。${info.pearl ? '里面还藏着一颗星光珍珠。' : ''}`),
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-shell-listen': '',
          onclick: () => { audio.sfx('tab'); ui.toast(SHELL_LISTEN.text); },
        }, '放在耳边听一听'),
        (chosen || answered) ? h('p', { class: 'fun-note' }, book.sold ? `已经换成 ${info.coins} 噗灵。` : '这枚海螺留下来当纪念了。') : h('div', { class: 'fun-pet-row' },
          h('button', {
            type: 'button', class: 'btn sm', 'data-shell-sell': '',
            onclick: () => {
              if (shellBook(S).sold) return;
              shellBook(S).sold = true;
              addCoins(info.coins, 'fun'); save(); audio.sfx('success'); chosen = 'sell';
              ui.toast(`🐚 换成 ${info.coins} 噗灵`, { icon: coinIco(), kind: 'live-reward' });
              paintPanel();
            },
          }, `换成 ${info.coins} 噗灵`),
          h('button', {
            type: 'button', class: 'btn alt sm', 'data-shell-keep': '',
            onclick: () => {
              const b = shellBook(S);
              if (!b.kept.includes(info.shape.id)) b.kept.push(info.shape.id);
              b.sold = false; save(); audio.sfx('tab'); chosen = 'keep';
              paintPanel();
            },
          }, '留下当纪念')),
        h('p', { class: 'fun-note' }, `收藏 ${book.kept.length}/${SHELL_SHAPES.length} 种轮廓 · 珍珠 ${book.pearls} 颗`),
        h('p', { class: 'fun-note' }, '留下就不换噗灵；关掉面板默认当作留下。珍珠攒着，之后可以镶在纪念框上。'),
      );
      if (hadFocus) focusIn(body, '[data-shell-listen]');
    };
    paintPanel();
    modal = ui.modal(body, { ribbon: '虹彩海螺', cls: 'live-modal', onClose: () => {
      const book = shellBook(S);
      if (!book.sold && !book.kept.includes(info.shape.id)) { book.kept.push(info.shape.id); save(); }
    } });
    return modal;
  };
  const placeShell = () => {
    town.inter = town.inter.filter((i) => i.id !== 'seashell');
    if (usedToday().shell) { shellGroup.visible = false; return; }
    const ok = SHELL_SPOTS.filter(([x, z]) => !town.blocked(x, z, 0.4));
    shellSpot = (ok.length ? ok : SHELL_SPOTS)[(gameDayNo() * 7 + 3) % (ok.length || SHELL_SPOTS.length)];
    shellGroup.position.set(shellSpot[0], 0.02, shellSpot[1]);
    shellGroup.visible = true;
    town.inter.push({
      id: 'seashell', x: shellSpot[0], z: shellSpot[1], r: 1.75,
      label: '🐚 岸边有虹彩海螺 · 捡起来', sub: '听听海浪带来的礼物',
      act: () => {
        const g = today();
        if (g.used.shell) return;
        const day = gameDayNo();
        const info = shellForDay(day);
        const book = shellBook(S);
        g.used.shell = 1; book.count += 1; book.place = info.place; book.day = dailyFunKey(S); book.sold = false;
        if (!book.shapes.includes(info.shape.id)) book.shapes.push(info.shape.id);
        if (info.pearl) book.pearls += 1;
        save();
        town.face(shellSpot[0], shellSpot[1]); town.act('work', 0.6);
        audio.sfx(info.pearl ? 'fanfare' : 'success');
        fx.sparkle(town.scene, here(shellSpot[0], shellSpot[1], 0.7), 10, SPARKLE_SHELL);
        shellPanel(info); placeShell();
      },
    });
  };
  placeShell();
  bus.on('reset', placeShell);
  bus.on('stateReplaced', placeShell);
  bus.on('newDay', placeShell);

  // —— 🌠 海岸观星墩：每日星光许愿（含星盘旋转光晕与微光音符升起） ——
  // 石座放在栈桥西侧，留出从钓场回镇的整条双向通道。
  const W = { x: 3.45, z: 18.6 };
  const wishStone = group();
  const wishStar = cbox(0.28, 0.28, 0.28, glow('#ffe27a', '#ff9fbd', 0.65, 2.0), 0, 0.95, 0, { r: 0.06, rx: 0.6, rz: 0.6 });
  const wishHalo = cyl(0.46, 0.46, 0.025, glow('#7fd3ee', '#bfe6ff', 0.45, 1.4), 0, 0.95, 0, { seg: 16, ...ns });
  const moteA = sph(0.045, glow('#ffe27a', '#ffffff', 0.65, 1.9), 0.28, 0.7, 0, ns);
  const moteB = sph(0.04, glow('#ff9fbd', '#ffc2d6', 0.6, 1.7), -0.28, 1.0, 0, ns);
  wishStone.add(
    cyl(0.45, 0.55, 0.35, '#e4dcd2', 0, 0, 0, { seg: 8 }),
    cyl(0.32, 0.38, 0.42, '#f1e9df', 0, 0.35, 0, { seg: 8 }),
    wishStar, wishHalo, moteA, moteB,
  );
  put(wishStone, W.x, W.z, 0, 0.65);

  // 统一每帧更新回调：复用模块级预分配算子 _kin，处理阻尼正弦摆动、彩蝶滑翔侧倾、星盘光晕与微光升起
  town.ticks.push((time, dt = 0.016) => {
    if (jump > 0) {
      jump = Math.max(0, jump - dt * 1.25);
      const k = 1 - jump;
      town.player.body.position.y = Math.sin(k * Math.PI) * 2.2;
      town.player.body.rotation.y = k * Math.PI * 2;
      town.player.body.rotation.z = Math.sin(k * Math.PI * 2) * 0.14;
      if (jump === 0) {
        town.player.body.position.y = 0; town.player.body.rotation.y = 0; town.player.body.rotation.z = 0;
        town.player.setPose('idle'); sh.userData.sq = 0.5; shSway = Math.max(shSway, 0.65); audio.sfx('step');
      }
    }
    if (shSway > 0) {
      shSway = Math.max(0, shSway - dt * 1.6);
      sh.rotation.z = Math.sin(time * 13) * shSway * 0.11;
      sh.rotation.x = Math.cos(time * 10) * shSway * 0.08;
    }
    if (capSway > 0) {
      capSway = Math.max(0, capSway - dt * 1.4);
      cap.rotation.z = Math.sin(time * 15) * capSway * 0.09;
    }
    if (ftSway > 0) {
      ftSway = Math.max(0, ftSway - dt * 1.5);
      ft.rotation.z = Math.sin(time * 14) * ftSway * 0.1;
      ft.rotation.x = Math.cos(time * 11) * ftSway * 0.07;
    }
    if (bfGroup.visible) {
      _kin.flap = Math.sin(time * 15.5) * 0.56 * (0.58 + 0.42 * Math.sin(time * 2.4));
      wingL.rotation.z = _kin.flap; wingR.rotation.z = -_kin.flap;
      bfGroup.position.x = bfSpot[0] + Math.cos(time * 1.8) * 0.35;
      bfGroup.position.z = bfSpot[1] + Math.sin(time * 2.3) * 0.28;
      bfGroup.position.y = 0.95 + Math.sin(time * 3.6) * 0.15;
      _kin.vx = -Math.sin(time * 1.8) * 0.63; _kin.vz = Math.cos(time * 2.3) * 0.644;
      _kin.bank = -Math.cos(time * 1.8) * 0.26; _kin.pitch = Math.cos(time * 3.6) * 0.15;
      bfGroup.rotation.set(_kin.pitch, Math.atan2(_kin.vx, _kin.vz), _kin.bank);
    }
    if (shellGroup.visible) {
      shellPearl.position.y = 0.16 + Math.sin(time * 2.8) * 0.018;
      shellPearl.scale.setScalar(0.92 + Math.sin(time * 3.4) * 0.1);
    }
    if (wishBoost > 0) wishBoost = Math.max(0, wishBoost - dt * 0.65);
    const spinRate = 1.2 + wishBoost * 2.4;
    wishStar.position.y = 0.95 + Math.sin(time * 2.4) * 0.08;
    wishStar.rotation.y = time * spinRate;
    wishStar.rotation.x = 0.6 + Math.sin(time * 1.8) * 0.15;
    wishHalo.position.y = wishStar.position.y;
    wishHalo.rotation.set(0.36 + Math.sin(time * 1.5) * 0.16, -time * (0.9 + wishBoost * 1.8), Math.cos(time * 1.2) * 0.16);
    _kin.p0 = (time * (0.48 + wishBoost * 0.35)) % 1; _kin.p1 = (_kin.p0 + 0.5) % 1;
    _kin.r0 = 0.36 * (1 - _kin.p0 * 0.35); _kin.r1 = 0.36 * (1 - _kin.p1 * 0.35);
    moteA.position.set(Math.cos(time * 2.2) * _kin.r0, 0.56 + _kin.p0 * 0.82, Math.sin(time * 2.2) * _kin.r0);
    moteB.position.set(Math.cos(time * 2.2 + Math.PI) * _kin.r1, 0.56 + _kin.p1 * 0.82, Math.sin(time * 2.2 + Math.PI) * _kin.r1);
    moteA.scale.setScalar(0.45 + Math.sin(_kin.p0 * Math.PI) * 0.75);
    moteB.scale.setScalar(0.45 + Math.sin(_kin.p1 * Math.PI) * 0.75);
  });

  // 观星面板：可选愿望、季节星形、愿望册与星光回响；奖励仍由 completeStarWish 每日一次。
  const starPanel = () => {
    const constellation = starConstellationFor(gameDayNo());
    const body = attachFunRowKeys(h('div', { class: 'fun-star' }));
    let picked = '', msg = null, modal;
    const paintPanel = () => {
      const wished = !!usedToday().starWish;
      const focusedWish = activeClosest('[data-wish-option]')?.getAttribute('data-wish-option') || '';
      const hadKeepFocus = !!activeClosest('[data-wish-keep]');
      const hadCommitFocus = !!activeClosest('[data-wish-commit]');
      paint(body,
        h('em', { class: 'bento-stat-bar' }, `今晚的星空：${constellation.name}`),
        h('p', { class: 'fun-note' }, constellation.note),
        h('div', { class: 'fun-star-sky' }, constellation.stars.map(([x, y]) => h('i', { style: { left: (x * 100).toFixed(1) + '%', top: (y * 100).toFixed(1) + '%' } }))),
        h('div', { class: 'fun-pet-row' }, WISH_OPTIONS.map((wish) => h('button', {
          type: 'button', class: 'fun-chip' + (picked === wish.id ? ' on' : ''), 'aria-pressed': String(picked === wish.id), 'data-wish-option': wish.id,
          onclick: () => { picked = wish.id; audio.sfx('tab'); paintPanel(); },
        }, wish.label))),
        picked
          ? h('p', { class: 'fun-note' }, WISH_OPTIONS.find((wish) => wish.id === picked)?.text)
          : h('p', { class: 'fun-note' }, '选一个悄悄话心愿，让今晚的海风与星光替你记住。'),
        h('div', { class: 'fun-pet-row' },
          h('button', {
            type: 'button', class: 'btn gold', 'data-wish-commit': '', disabled: !picked || wished,
            onclick: () => {
              const result = completeStarWish(S);
              if (!result.ok) { ui.toast(result.message, { kind: 'warn' }); audio.sfx('error'); return; }
              if (result.already) { ui.toast('今天的心愿已经留在石头上了，星光会替你保管。'); audio.sfx('tab'); paintPanel(); return; }
              const book = starBook(S);
              book.wish = picked;
              book.wishes.push({ id: picked, day: dailyFunKey(S) });
              if (book.wishes.length > 8) book.wishes.shift();
              save(); wishBoost = 1;
              town.face(W.x, W.z); town.act('cheer', 0.85);
              town.momo?.setPose?.('cheer', 2.2);
              squashPulse(wishStone, 0.16, 0.34, 1.25);
              audio.sfx('fanfare');
              fx.confetti(town.scene, here(W.x, W.z, 2.2), 20);
              fx.sparkle(town.scene, here(W.x, W.z, 1.5), 14, SPARKLE_STAR);
              ui.toast(result.night ? '🌠 星光接住了小小心愿：获得 +50 噗灵与 1 袋有机花肥！' : '☀️ 把心愿留给晚风：获得 +50 噗灵与 1 袋有机花肥！', { icon: coinIco(), kind: 'live-reward' });
              ui.refreshAll?.();
              msg = '星光记住了这个愿望。'; paintPanel();
            },
          }, wished ? '今天已经许过愿了' : '把心愿留给星光'),
          h('button', {
            type: 'button', class: 'btn alt sm', 'data-wish-keep': '', disabled: !picked,
            onclick: () => {
              if (!picked) return;
              const book = starBook(S);
              book.wish = picked;
              book.wishes.push({ id: picked, day: dailyFunKey(S) });
              if (book.wishes.length > 8) book.wishes.shift();
              save(); wishBoost = 0.6; audio.sfx('tab');
              msg = '写进愿望册了：不领奖励，也可以记住这一次。'; paintPanel();
            },
          }, '只记进愿望册')),
        msg ? h('p', { class: 'fun-note' }, msg) : null,
        h('p', { class: 'fun-note' }, starEchoLine(S)),
        h('p', { class: 'fun-note' }, '许愿后可以直接开拍照模式，把这一夜留下来。'),
      );
      if (focusedWish) focusIn(body, `[data-wish-option="${focusedWish}"]`);
      else if (hadKeepFocus || hadCommitFocus) focusIn(body, '[data-wish-keep]:not(:disabled), [data-wish-option]');
    };
    paintPanel();
    modal = ui.modal(body, { ribbon: '海岸观星', cls: 'live-modal', onEscape: () => { if (picked) { const prev = picked; picked = ''; audio.sfx('tab'); paintPanel(); focusIn(body, `[data-wish-option="${prev}"]`); return true; } return false; } });
    return modal;
  };
  town.inter.push({
    id: 'starWish', x: W.x, z: W.z + 0.95, r: 1.85,
    label: () => (usedToday().starWish ? '🌠 观星许愿石 · 今日已许愿' : (gameClockHour(S.clock) >= 18 || gameClockHour(S.clock) < 5) ? '🌠 观星许愿石 · 向星光许愿' : '🌠 观星许愿石 · 留一个心愿'),
    sub: '每日一次星光赐福与有机花肥',
    act: () => { starPanel(); },
  });

  return { C, B, F, W, placeBottle, placeButterfly, placeShell, petPanel, fortunePanel, capsulePanel, drawCapsule, shroomPanel, bottlePanel, butterflyPanel, shellPanel, starPanel, momoGuidePanel, spot: () => spot };
}

export { installTownFun as installFun };
