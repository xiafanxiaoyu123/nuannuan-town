// 星梦裁缝铺：选曲面板、延迟校准面板、分段练习重试条、接力/金梭辅助及成衣结算组装子模块
import { panelArt } from '../ui/components/panel-art.js';
import { hudArt } from './hud-art.js';
import { THREE, cbox, box, frustum, group } from '../core/kit.js';
import { S, save } from '../core/state.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { feel } from '../core/kernel.js';
import { h, popIn, squashPulse, dragScroll } from '../core/util.js';
import { ui } from '../ui/ui.js';
import { scoreStyleContest } from '../shared/style-contest.js';
import { tailorAssistRate, tailorHandGoal } from '../shared/tailor-service.js';
import { TAILOR_SONGS, TAILOR_SONG_ORDER, TAILOR_DIFFICULTIES, TAILOR_VOICES, VOICE_ORDER, DEFAULT_DIFFICULTY, TAILOR_TUTORIAL_ID, TAILOR_TUTORIAL_DURATION, duetGroups, summarizeTiming, timingBar, timingLine, timingCoach, medianOffset, sanitizeCalibration, CALIBRATION_TAPS, CALIBRATION_PERIOD, calibrationOffset, rearmCalibration, retryAnchor, aiLanesFor, voiceLabel, tailorStageCurriculum } from './tailor-lanes.js';

function wait(seconds) { return new Promise((resolve) => setTimeout(resolve, Math.max(0, seconds) * 1000)); }
function syncTailorCoutureSession(crest) {
  if (!crest) return;
  scoreStyleContest.setSessionCoutureCrest?.(crest);
  if (S && typeof S === 'object' && !Object.isFrozen(S)) {
    Object.defineProperty(S, 'coutureCrest', { value: crest, writable: true, configurable: true, enumerable: false });
  }
}

// ————————————————— 选曲 / 难度 / 声部 / 练习 —————————————————
export function buildTailorSongPanel(tailor) {
  tailor.songCards = new Map();
  const card = (id, title, meta, detail, testId) => {
    const el = h('button', { type: 'button', class: 'tailor-songcard bento-row-card bento-tile', 'data-tailor-song': testId, onclick: () => tailor.selectSong(id) },
      panelArt('song-' + testId), h('b', {}, title, !tailor.endless && id === tailor.curriculum.recSong ? h('small', {}, '推荐') : null),
      h('span', { class: 'tailor-songmeta' }, meta), h('em', {}, detail));
    tailor.songCards.set(id, el);
    return el;
  };
  const tutorialCard = card(TAILOR_TUTORIAL_ID, '手工教学谱 · 四课连奏', `时长 ${TAILOR_TUTORIAL_DURATION} 秒 · 104 BPM`, '稳拍 → 切分 → 长按 → 双声部，每个音都是手写的', 'tutorial');
  tailor.songList = h('div', { class: 'tailor-songlist' }, tutorialCard,
    ...TAILOR_SONGS.map((song) => card(song.id, song.name, `时长 ${song.duration} 秒 · ${song.bpm} BPM · ${song.style}`, song.corePoints, song.id)));
  dragScroll(tailor.songList); // 矮屏横滑；放得下时不起作用
  tailor.diffBtns = h('div', { class: 'tailor-optrow bento-row-card', 'data-tailor-opts': 'difficulty' },
    h('span', { class: 'tailor-optlabel' }, '难度'),
    ...Object.values(TAILOR_DIFFICULTIES).map((diff) => h('button', {
      type: 'button', class: 'tailor-chip bento-tile', 'data-tailor-difficulty': diff.id, style: { '--c': diff.tone },
      onclick: () => tailor.setDifficulty(diff.id),
    }, diff.name)));
  tailor.voiceBtns = h('div', { class: 'tailor-optrow bento-row-card', 'data-tailor-opts': 'voice' },
    h('span', { class: 'tailor-optlabel' }, '声部'),
    ...VOICE_ORDER.map((id) => h('button', {
      type: 'button', class: 'tailor-chip bento-tile', 'data-tailor-voice': id,
      onclick: () => tailor.setVoice(id),
    }, TAILOR_VOICES[id].name)));
  tailor.practiceBtn = h('button', { type: 'button', class: 'tailor-chip bento-tile', 'data-tailor-practice-toggle': '', onclick: () => tailor.setPractice(!tailor.practice) }, '练习模式');
  const fabrics = Object.values(TAILOR_DIFFICULTIES.fabrics || {});
  tailor.fabricBtns = fabrics.map((fab) => h('button', {
    type: 'button', class: 'tailor-chip bento-tile', 'data-tailor-fabric': fab.id, style: { '--c': fab.color },
    title: `${fab.name} · ${fab.tag}`, onclick: () => tailor.selectFabric(fab.id),
  }, fab.name));
  tailor.assistText = h('em', { class: 'tailor-assist bento-stat-bar', 'data-tailor-assist-info': '' });
  tailor.calibText = h('em', { class: 'tailor-calib-text bento-tile', 'data-tailor-calib-text': '' });
  tailor.starPreview = h('span', { class: 'tailor-star-preview', 'data-tailor-star-preview': '' });
  const rule = tailor.modifier?.name ? ` · ${tailor.modifier.name}` : '';
  const title = tailor.endless ? '星梦裁缝铺 · 无尽演奏' : `第 ${tailor.stage} 关 · ${tailor.curriculum.garmentTheme}${rule} · ${tailor.curriculum.trialLabel}`;
  tailor.songPanel = h('div', { class: 'tailor-songpanel bento-row-card', 'data-tailor-songpanel': '', hidden: true },
    h('h3', {}, title, tailor.starPreview),
    h('p', { class: 'tailor-songsub bento-stat-bar' }, '手缝即时得分，接拍越多，搭档的合奏分就越高。练习可重试，不发营业奖励。'),
    tailor.songList,
    h('div', { class: 'tailor-optbox bento-row-card' }, tailor.diffBtns, tailor.voiceBtns,
      h('div', { class: 'tailor-optrow bento-row-card', 'data-tailor-opts': 'practice-fabric' }, h('span', { class: 'tailor-optlabel' }, '练习/面料'), tailor.practiceBtn,
        ...tailor.fabricBtns)),
    tailor.assistText,
    h('div', { class: 'tailor-songactions bento-stat-bar' },
      h('button', { type: 'button', class: 'tailor-btn primary bento-tile', 'data-tailor-start': '', onclick: () => tailor.confirmSong() }, '开始演奏'),
      h('button', { type: 'button', class: 'tailor-btn ghost bento-tile', 'data-tailor-calib': '', onclick: () => tailor.openCalibration() }, '跟拍校准'),
      h('button', { type: 'button', class: 'tailor-btn ghost bento-tile', 'data-tailor-back': '', onclick: () => confirmTailorSong(tailor, false) }, '返回小镇'),
      tailor.calibText));
  tailor.hudEl.append(tailor.songPanel);
  mountTailorEncoreBadge(tailor);
  tailor.syncSongPanel();
}

function encoreReady(tailor) {
  return tailor.combo >= 8 && (tailor.feverActive || tailor.sectionId === 'chorus' || tailor.moodId === 'chorus');
}

function showEncoreProgress(tailor) {
  if (!tailor.playing) return;
  if (tailor.encoreTransformed) {
    tailor.showSectionTip('返场演出已达成，演出评价不计入营业额', 1800);
    return;
  }
  if (encoreReady(tailor)) {
    TAILOR_DIFFICULTIES.triggerEncoreTransformation(tailor);
    return;
  }
  tailor.showSectionTip(`副歌或华彩时连击 8 次变装 · 当前 ×${tailor.combo}`, 1800);
}

function mountTailorEncoreBadge(tailor) {
  const triggerEncore = TAILOR_DIFFICULTIES.triggerEncoreTransformation;
  const evalEncore = TAILOR_DIFFICULTIES.evalEncoreBonusBar;
  const evalCoutureStage = TAILOR_DIFFICULTIES.evalCoutureStage;
  const evalFabricSongHarmony = TAILOR_DIFFICULTIES.evalFabricSongHarmony;
  const forgeCoutureCrest = TAILOR_DIFFICULTIES.forgeCoutureCrest;
  tailor.encoreTransformed = Boolean(tailor.encoreTransformed);
  tailor.scoreMult = tailor.encoreTransformed ? 1.35 : 1.0;
  tailor.encoreBonusPoints = tailor.encoreBonusPoints || 0;
  tailor.encoreBadge = tailor.encoreBadge || '👑返场闪耀大奖';
  tailor.triggerEncoreTransformation = (opts) => triggerEncore(tailor, opts);
  tailor.evalEncoreBonusBar = (stats) => evalEncore(stats || tailor);
  tailor.evalCoutureStage = (arg, opts) => evalCoutureStage(arg ?? tailor, opts);
  tailor.evalFabricSongHarmony = (fab, song, stats) => evalFabricSongHarmony(fab ?? tailor, song ?? tailor.songId, stats ?? tailor);
  tailor.forgeCoutureCrest = (arg, song, stats) => forgeCoutureCrest(arg ?? tailor, song ?? tailor.songId, stats ?? tailor);
  tailor.coutureStage = evalCoutureStage(tailor);
  tailor.fabricHarmony = evalFabricSongHarmony(tailor);
  tailor.coutureCrest = tailor.fabricHarmony.coutureCrest;
  if (tailor.constructor && !tailor.constructor.triggerEncoreTransformation) {
    Object.assign(tailor.constructor, {
      triggerEncoreTransformation: triggerEncore,
      evalEncoreBonusBar: evalEncore,
      coutureStages: TAILOR_DIFFICULTIES.coutureStages,
      evalCoutureStage,
      evalFabricSongHarmony,
      forgeCoutureCrest,
    });
  }
  if (!tailor.encoreEl && tailor.hudEl) {
    tailor.encoreEl = h('button', {
      type: 'button',
      class: 'tailor-encore-badge bento-tile' + (tailor.encoreTransformed ? ' active' : ''),
      'data-tailor-encore': tailor.encoreTransformed ? 'active' : 'ready',
      title: '副歌或华彩时达到 8 连击，自动变装。返场评价与营业额分开计算。',
      onclick: () => showEncoreProgress(tailor),
    }, hudArt('crown'), h('small', { class: 'tl-caption' }, '返场'), h('span', { class: 'tl-say' }, '✨副歌闪耀变装 · 8 连击 · 👑返场闪耀大奖'));
    tailor.hudEl.append(tailor.encoreEl);
  }
}
Object.assign(buildTailorSongPanel, {
  triggerEncoreTransformation: TAILOR_DIFFICULTIES.triggerEncoreTransformation,
  evalEncoreBonusBar: TAILOR_DIFFICULTIES.evalEncoreBonusBar,
  coutureStages: TAILOR_DIFFICULTIES.coutureStages,
  evalCoutureStage: TAILOR_DIFFICULTIES.evalCoutureStage,
  evalFabricSongHarmony: TAILOR_DIFFICULTIES.evalFabricSongHarmony,
  forgeCoutureCrest: TAILOR_DIFFICULTIES.forgeCoutureCrest,
});

export function buildTailorCalibrationPanel(tailor) {
  tailor.calibDots = h('div', { class: 'tailor-calib-dots bento-stat-bar', 'data-tailor-calib-dots': '' });
  tailor.calibInfo = h('p', { class: 'tailor-calib-info bento-row-card', 'data-tailor-calib-info': '' });
  tailor.calibBackBtn = h('button', { type: 'button', class: 'tailor-btn ghost bento-tile', 'data-tailor-calib-cancel': '', onclick: () => tailor.closeCalibration() }, '取消');
  tailor.calibTapBtn = h('button', { type: 'button', class: 'tailor-calib-tap bento-tile', 'data-tailor-calib-tap': '', onclick: () => tailor.tapCalibration() }, '跟着节拍按这里 / 空格');
  tailor.calibPanel = h('div', { class: 'tailor-calibpanel bento-row-card', 'data-tailor-calibpanel': '', hidden: true },
    h('h3', {}, '跟拍校准 · 10 次'),
    h('p', { class: 'tailor-calib-guide bento-stat-bar' }, '每拍点一次，只存 10 拍的中位偏移。更换耳机或音箱后可重新校准。'),
    tailor.calibDots, tailor.calibInfo, tailor.calibTapBtn,
    h('div', { class: 'tailor-songactions bento-stat-bar' }, tailor.calibBackBtn));
  tailor.hudEl.append(tailor.calibPanel);
  tailor.renderCalibration();
}

export function buildTailorRetryBar(tailor) {
  tailor.retryBadge = h('span', { class: 'tailor-retry-note bento-stat-bar' }, '练习模式 · 不发奖励');
  tailor.retryBar = h('div', { class: 'tailor-retrybar bento-stat-bar', 'data-tailor-retrybar': '', hidden: true },
    tailor.retryBadge,
    h('button', { type: 'button', class: 'tailor-chip bento-tile', 'data-tailor-retry': 'chorus', onclick: () => tailor.retrySection('chorus') }, '重试副歌'),
    h('button', { type: 'button', class: 'tailor-chip bento-tile', 'data-tailor-retry': 'long', onclick: () => tailor.retrySection('long') }, '重试长按小节'));
  tailor.hudEl.append(tailor.retryBar);
}

function markOption(el, active) {
  el.classList.toggle('active', active);
  el.setAttribute('aria-pressed', String(active));
}

function sewingBrief(tailor, plan) {
  if (tailor.endless) return '左两轨手缝 · 右两轨搭档接拍';
  const { chart, handGoal } = plan;
  const own = chart.filter(n => !tailor.aiLanes.has(n.lane));
  if (tailor.coop) return `1P 左两轨 · 2P 右两轨 · 共 ${own.length} 颗`;
  if (!tailor.aiLanes.size) return `全轨手缝 ${own.length} 颗`;
  const side = tailor.aiLanes.has(2) ? '左' : '右';
  const join = own[0]?.time > 6 ? ` · 第 ${Math.floor(own[0].time)} 秒加入` : '';
  return `${side}两轨 ${own.length} 颗${join} · 手缝 ${handGoal} 颗计满合奏分`;
}

export function syncTailorSongPanel(tailor) {
  for (const [id, el] of tailor.songCards) {
    markOption(el, id === tailor.songId);
    // 矮屏曲目只有一排，把选中的那首滑进来
    if (id === tailor.songId && tailor.songList?.scrollWidth > tailor.songList?.clientWidth + 2) tailor.songList.scrollLeft = el.offsetLeft - tailor.songList.offsetLeft - el.offsetWidth;
  }
  tailor.diffBtns.querySelectorAll('[data-tailor-difficulty]').forEach(el => markOption(el, el.dataset.tailorDifficulty === tailor.difficultyId));
  tailor.voiceBtns.querySelectorAll('[data-tailor-voice]').forEach(el => {
    el.disabled = tailor.coop;
    markOption(el, el.dataset.tailorVoice === (tailor.coop ? 'both' : tailor.voiceId));
  });
  for (const el of tailor.fabricBtns) markOption(el, el.dataset.tailorFabric === tailor.fabricId);
  markOption(tailor.practiceBtn, tailor.practice);
  tailor.practiceBtn.disabled = tailor.endless;
  tailor.practiceBtn.title = tailor.endless ? '无尽模式不支持练习重试' : '练习模式不发噗灵，可以重试副歌和长按小节';
  const diff = tailor.difficultyDef;
  const harmony = TAILOR_DIFFICULTIES.evalFabricSongHarmony(tailor);
  tailor.fabricHarmony = harmony;
  tailor.coutureCrest = harmony.coutureCrest;
  const plan = tailor.endless ? null : tailor.sewingPlan();
  tailor.starPreview.textContent = !plan ? '' : tailor.practice ? '练习不计星' : `★ ${plan.starAt.join(' / ')}`;
  tailor.starPreview.title = '一星、二星、三星所需营业分';
  const mode = tailor.practice ? '练习无奖励' : `${diff.name} ±${Math.round(diff.hitWindow * 1000)}ms`;
  tailor.assistText.textContent = `${mode} · ${sewingBrief(tailor, plan)} · ${harmony.harmonyLabel}`;
  const saved = sanitizeCalibration(S.settings?.tailorCalib);
  tailor.calibText.textContent = saved === null ? '尚未校准，默认 0ms' : `已保存校准 ${saved > 0 ? '+' : ''}${saved}ms`;
}

export function selectTailorSong(tailor, id) {
  const valid = id === TAILOR_TUTORIAL_ID || TAILOR_SONG_ORDER.includes(id);
  if (!valid) return false;
  tailor.songId = id;
  tailor.syncSongPanel();
  audio.sfx('tab');
  feel.cue('pill_select');
  return true;
}

export function setTailorDifficulty(tailor, id) {
  const norm = id === 'normal' ? 'standard' : id;
  if (!TAILOR_DIFFICULTIES[norm]) return false;
  tailor.difficultyId = norm;
  if (!tailor.endless && tailor.chart && tailor.ci === 0 && !tailor.notes?.length) tailor.makeChart();
  tailor.syncSongPanel();
  audio.sfx('tab');
  feel.cue('pill_select');
  return true;
}

export function setTailorVoice(tailor, id) {
  if (!TAILOR_VOICES[id]) return false;
  tailor.voiceId = id;
  tailor.onCoopToggle();
  audio.sfx('tab');
  feel.cue('pill_select');
  return true;
}

export function setTailorPractice(tailor, on) {
  if (tailor.endless) return false;
  tailor.practice = on === true;
  tailor.syncSongPanel();
  audio.sfx('tab');
  feel.cue('pill_select');
  return true;
}

export function confirmTailorSong(tailor, start = true) {
  tailor.songPanel.hidden = true;
  tailor.calibPanel.hidden = true;
  clearInterval(tailor.calibTimer);
  if (tailor.calib) tailor.calib.active = false;
  audio.sfx(start ? 'go' : 'tab');
  const resolve = tailor.songResolve;
  tailor.songResolve = null;
  resolve?.(start);
  return true;
}

export function pickTailorSong(tailor, valid) {
  if (tailor.endless || !tailor.songPanel) return Promise.resolve();
  tailor.songPanel.hidden = false;
  tailor.syncSongPanel();
  return new Promise((resolve) => {
    tailor.songResolve = resolve;
    const timer = setInterval(() => {
      if (!valid()) { clearInterval(timer); if (tailor.songResolve) { tailor.songResolve = null; resolve(); } }
      else if (!tailor.songResolve) clearInterval(timer);
    }, 250);
  });
}

export function runTailorFlow(tailor) {
  if (tailor._runPromise) return tailor._runPromise;
  tailor.applyStageTools();
  tailor._runPromise = new Promise((res) => {
    tailor.resolve = res;
    const valid = () => !tailor.dead && app.view === tailor;
    (async () => {
      const hadTailorTut = !!(S.tut?.[tailor.id] || S.settings?.tutorialSeen?.[tailor.id]);
      // 与其他店一致：第一次只放店铺引导，规则讲解留到下一局
      const firstVisit = S.settings?.autoTutorials !== false && !hadTailorTut;
      for (const id of firstVisit ? [tailor.id] : [tailor.id, tailor.endless ? 'endless' : 'levels']) {
        await ui.tutorial(id, false, { valid });
        if (!valid()) { res('exit'); return; }
      }
      if (tailor.endless) {
        const ready = await tailor.choosePlan();
        if (!valid() || !ready) { res('exit'); return; }
      } else if (hadTailorTut || tailor.stage > 1) {
        const selected = await tailor.pickSong(valid);
        if (!valid() || selected === false) { res('exit'); return; }
      } else {
        tailor.songConfirmed = true;
      }
      if (tailor.practice && tailor.shiftTheme) {
        tailor.bonusIntro.querySelector('em').textContent = '练习可以重试小节，本局不计星也不盖章';
      }
      tailor.countdown();
    })();
  });
  return tailor._runPromise;
}

// ————————————————— 跟拍校准（只保存一个偏移值） —————————————————
export function openTailorCalibration(tailor) {
  if (tailor.calib?.active) return false;
  tailor.songPanel.hidden = true;
  tailor.calibPanel.hidden = false;
  tailor.calib = { active: true, samples: [], beatAt: null, nextAt: tailor.calibClock() + 900, beatCount: 0 };
  tailor.renderCalibration();
  clearInterval(tailor.calibTimer);
  tailor.calibTimer = setInterval(() => tailor.pumpCalibration(), 40);
  audio.sfx('pop');
  return true;
}

export function closeTailorCalibration(tailor) {
  clearInterval(tailor.calibTimer);
  if (tailor.calib) tailor.calib.active = false;
  tailor.calibPanel.hidden = true;
  tailor.songPanel.hidden = false;
  tailor.syncSongPanel();
  return true;
}

export function pumpTailorCalibration(tailor) {
  const calib = tailor.calib;
  if (!calib?.active) return false;
  const now = tailor.calibClock();
  if (document.hidden || now - calib.nextAt > CALIBRATION_PERIOD / 2) {
    rearmCalibration(calib, now);
    return false;
  }
  if (now < calib.nextAt || calib.samples.length >= CALIBRATION_TAPS) return false;
  const pending = calib.pendingAt;
  calib.pendingAt = null;
  calib.tapped = false;
  calib.beatAt = now;
  calib.nextAt = now + CALIBRATION_PERIOD;
  calib.beatCount++;
  audio.sfx('tick');
  tailor.calibTapBtn.classList.remove('pulse');
  void tailor.calibTapBtn.offsetWidth;
  tailor.calibTapBtn.classList.add('pulse');
  if (pending != null) tapTailorCalibration(tailor, pending);
  return true;
}

export function tapTailorCalibration(tailor, now = tailor.calibClock()) {
  if (document.hidden) return null;
  const calib = tailor.calib;
  const offset = calibrationOffset(calib, now);
  if (offset === null) return null;
  audio.sfx('good');
  tailor.renderCalibration();
  if (calib.samples.length >= CALIBRATION_TAPS) tailor.finishCalibration();
  return offset;
}

export function finishTailorCalibration(tailor) {
  clearInterval(tailor.calibTimer);
  const median = sanitizeCalibration(medianOffset(tailor.calib.samples)) ?? 0;
  tailor.calibMs = median;
  S.settings ||= {};
  S.settings.tailorCalib = median;
  save();
  tailor.calib.active = false;
  tailor.renderCalibration(true);
  feel.cue('warm_chime');
  tailor.judge(`校准完成 · ${median > 0 ? '+' : ''}${median}ms`, '#7fc4f5');
  return median;
}

export function renderTailorCalibration(tailor, done = false) {
  if (!tailor.calibDots) return;
  const n = tailor.calib?.samples?.length || 0;
  const current = medianOffset(tailor.calib?.samples || []);
  tailor.calibDots.textContent = '●'.repeat(n) + '○'.repeat(Math.max(0, CALIBRATION_TAPS - n));
  done ||= !tailor.calib?.active && n === CALIBRATION_TAPS;
  tailor.calibBackBtn.textContent = done ? '返回选曲' : '取消';
  if (done) {
    tailor.calibInfo.textContent = `校准完成：${tailor.calibMs > 0 ? '+' : ''}${tailor.calibMs}ms（${CALIBRATION_TAPS} 次中位）`;
    tailor.calibTapBtn.disabled = true;
    tailor.calibTapBtn.textContent = '校准完成';
  } else {
    tailor.calibInfo.textContent = n ? `已跟拍 ${n}/${CALIBRATION_TAPS} 次 · 当前中位 ${current > 0 ? '+' : ''}${current}ms` : `等待节拍… 0/${CALIBRATION_TAPS}`;
    tailor.calibTapBtn.disabled = false;
    tailor.calibTapBtn.textContent = tailor.touchMode ? '跟着节拍点这里' : '跟着节拍按这里 / 空格';
  }
  tailor.syncSongPanel();
}

// ————————————————— 接力 / 金梭辅助 / 双声部协作 —————————————————
export function syncTailorRelayBadge(tailor) {
  const rKey = tailor.touchMode ? '' : ' (R)';
  const vKey = tailor.touchMode ? '' : ' (V)';
  if (tailor.relaySpan) {
    const left = tailor.relayCharges || 0;
    tailor.relaySpan.classList.toggle('empty', !left);
    tailor.relaySpan.children[2].textContent = left || '';
    tailor.relaySpan.children[1].textContent = `🧵搭档补针×${left}${rKey}`;
  }
  if (tailor.shuttleSpan) {
    const live = tailor.shuttleActiveT > 0, left = tailor.goldenShuttleCharges || 0;
    tailor.shuttleSpan.classList.toggle('live', live);
    tailor.shuttleSpan.classList.toggle('empty', !live && !left);
    tailor.shuttleSpan.style.setProperty('--left', live ? (tailor.shuttleActiveT / 5).toFixed(2) : '0');
    tailor.shuttleSpan.children[2].textContent = live ? '' : left || '';
    tailor.shuttleSpan.children[1].textContent = live
      ? `✨金梭稳针中 ${Math.ceil(tailor.shuttleActiveT)}s`
      : `✨金梭稳针×${left}${vKey}`;
  }
}

export function useTailorGoldenShuttle(tailor) {
  if (!tailor.playing || (tailor.goldenShuttleCharges || 0) <= 0 || tailor.shuttleActiveT > 0) return false;
  tailor.goldenShuttleCharges--;
  tailor.shuttleActiveT = 5.0;
  tailor.syncRelayBadge();
  audio.sfx('perfect');
  tailor.judge('✨金梭压脚开启 · 5s稳针精修!', '#ffd76a');
  return true;
}

export function tailorStageTrialStatus(tailor) {
  const c = tailor.curriculum || tailorStageCurriculum(tailor.stage);
  const kind = c.trialKind;
  const goal = c.trialGoal || 1;
  const cur = !tailor.handCount ? 0 : kind === 'perfect' ? (tailor.stats?.perfect || 0)
    : kind === 'combo' ? (tailor.maxCombo || 0)
    : kind === 'long' ? (tailor.longDone || 0)
    : kind === 'gold' ? (tailor.goldStitches || 0)
    : (tailor.garments || 0);
  return { title: c.title, theme: c.garmentTheme, label: c.trialLabel, cur, goal, bonus: c.bonus || 20, done: cur >= goal };
}

export function triggerTailorRelayStitch(tailor) {
  if (!tailor.playing || (tailor.relayCharges || 0) <= 0) return false;
  const t = tailor.judgeTime();
  const target = tailor.notes.find((n) => n.state === 'fly' && !tailor.holding[n.lane] && Math.abs(n.time - t) <= tailor.hitWindow * 1.6);
  if (!target) { audio.sfx('step'); return false; }
  tailor.relayCharges--;
  tailor.relaySaves = (tailor.relaySaves || 0) + 1;
  tailor.syncRelayBadge();
  target.assisted = true;
  tailor.stitch(target, false, 0);
  tailor.judge('🧵搭档接力补针!', '#6fcf9f');
  return true;
}

export function onTailorCoopToggle(tailor) {
  tailor.aiLanes = tailor.coop ? new Set() : new Set(aiLanesFor(tailor.voiceId));
  if (tailor.chart && !tailor.ci) {
    tailor.handGoal = tailorHandGoal(tailor.chart, tailor.aiLanes, tailor.endless);
    if (tailor.modifier?.id === 'strict') {
      tailor.starAt = tailor.sewingPlan().starAt;
      tailor.syncGoalProgress?.();
    }
  }
  tailor.keyEls?.forEach((el, i) => {
    const who = tailor.coop ? (i < 2 ? '1P' : '2P') : tailor.aiLanes.has(i) ? '搭档' : '你';
    el.dataset.role = tailor.aiLanes.has(i) ? 'partner' : 'player';
    el.querySelector('.lane-part').textContent = who;
    el.setAttribute('aria-label', `${who} · ${el.querySelector('.lane-name').textContent}轨道 ${el.querySelector('.kbd').textContent}`);
  });
  tailor.syncSewProgress();
  if (tailor.diffBtns) tailor.syncSongPanel();
}

export function partnerTailorStitch(tailor) {
  if (!tailor.playing || tailor.coop || !tailor.aiLanes.size) return false;
  let handled = false;
  const t = tailor.judgeTime();
  for (const n of tailor.notes) {
    if (!tailor.aiLanes.has(n.lane) || n.state !== 'fly' || tailor.holding[n.lane] || t < n.time + 0.025 || t - n.time > tailor.hitWindow) continue;
    n.assisted = true;
    if (tailor.stitch(n, false, Math.round((t - n.time) * 1000))) { tailor.aiSewed++; handled = true; }
  }
  return handled;
}

export function noteTailorDuetHit(tailor, n, laneCol) {
  if (!n.duet) return false;
  const grp = tailor.duetState.get(n.duet);
  if (!grp || grp.done || grp.failed) return false;
  grp.hit.add(n);
  if (grp.hit.size < grp.notes.length) return false;
  grp.done = true;
  if (grp.kind === 'chord') {
    tailor.chordSyncs++;
    tailor.judge('🤝双声部和弦 · 同步成功!', '#ffd76a');
    tailor.scoreStitch(n, 6);
  } else {
    tailor.callAnswers++;
    tailor.judge('🤝左右轮答 · 接上了!', '#86d6b0');
    tailor.scoreStitch(n, 8);
  }
  fx.sparkle(tailor.scene, tailor.stitchPoint(n.lane, 0.4), 14, ['#ffd76a', '#ffffff', laneCol[n.lane]]);
  audio.sfx('success');
  return true;
}

export function noteTailorDuetMiss(tailor, n) {
  if (!n.duet) return;
  const grp = tailor.duetState.get(n.duet);
  if (grp && !grp.done) grp.failed = true;
}

// ————————————————— 成衣展示与练习重试 —————————————————
export function syncTailorMannequin(tailor) {
  if (!tailor.mannequinParts) return;
  const fab = TAILOR_DIFFICULTIES.fabrics?.[tailor.fabricId] || TAILOR_DIFFICULTIES.fabrics?.velvet;
  if (fab?.color) {
    tailor.mannequinTint = fab.color;
    tailor.mannequinParts[0]?.material?.color?.set?.(fab.color);
    tailor.mannequinParts[1]?.material?.color?.set?.(fab.color);
  }
  const step = tailor.sewn % 14;
  const thresholds = [3, 7, 10, 13];
  [0, 2].forEach((idx) => {
    const part = tailor.mannequinParts[idx];
    const show = step >= thresholds[idx] || (idx === 0 && tailor.sewn >= 14);
    if (show && !part.visible) { part.visible = true; popIn(part, 0.25); }
    else if (!show) part.visible = false;
  });
  if (tailor.mannequin && thresholds.includes(step)) squashPulse(tailor.mannequin, 0.1, 0.22, 1);
  tailor.mannequinParts[3].visible = tailor.longDone > 0;
  const prevStep = tailor.coutureStage?.step || 1;
  const stageInfo = TAILOR_DIFFICULTIES.evalCoutureStage(tailor);
  tailor.coutureStage = stageInfo;
  if (Array.isArray(tailor.coutureStageParts)) {
    tailor.coutureStageParts.forEach((part, idx) => {
      const show = idx < stageInfo.step;
      if (show && !part.visible) { part.visible = true; popIn(part, 0.25); }
      else if (!show && part.visible) part.visible = false;
    });
  }
  if (tailor.playing && stageInfo.step > prevStep) {
    tailor.showSectionTip?.(stageInfo.banner, 1400);
  }
  if (encoreReady(tailor) && !tailor.encoreTransformed) {
    TAILOR_DIFFICULTIES.triggerEncoreTransformation(tailor);
  }
}

export function finishTailorGarment(tailor, note) {
  const i = tailor.garments++;
  tailor.progNum.lastChild.textContent = tailor.garments;
  tailor.progNum.setAttribute('aria-label', `成衣 ${tailor.garments} 件`);
  const cols = ['#ff9fbd', '#b9a4f2', '#9fe0c5', '#ffe27a', '#8fd0f5', '#ffc9a8'];
  const g = group(-3.9 + (i % 9) * 0.97, -0.05, 0.1);
  const c = cols[i % cols.length];
  const styleIdx = i % 4;
  g.add(cbox(0.5, 0.05, 0.05, '#b3855f', 0, 0, 0, { r: 0.02 }));
  g.add(box(0.5, 0.42, 0.2, c, 0, -0.5, 0, { r: 0.07 }));
  if (styleIdx === 0) {
    g.add(frustum(0.5, 0.86, 0.5, c, 0, -1.0, 0, { sz: 0.4 }));
  } else if (styleIdx === 1) {
    g.add(frustum(0.42, 0.68, 0.28, '#fff7fb', 0, -0.78, 0, { sz: 0.4 }));
    g.add(frustum(0.55, 0.88, 0.3, c, 0, -1.06, 0, { sz: 0.4 }));
  } else if (styleIdx === 2) {
    g.add(box(0.44, 0.42, 0.18, c, 0, -0.88, 0, { r: 0.06 }));
    g.add(frustum(0.36, 0.78, 0.28, '#fff5f8', 0, -1.16, 0, { sz: 0.38 }));
  } else {
    g.add(cbox(0.68, 0.22, 0.24, '#fff7fb', 0, -0.24, 0, { r: 0.06 }));
    g.add(frustum(0.48, 0.82, 0.48, c, 0, -0.98, 0, { sz: 0.4 }));
  }
  g.add(cbox(0.14, 0.1, 0.06, '#ffffff', 0, -0.2, 0.11, { r: 0.03 }));
  tailor.rack.add(g);
  popIn(g, 0.5);
  if (tailor.mannequin) {
    squashPulse(tailor.mannequin, 0.14, 0.3, 1);
    tailor.mannequinSpinT = 0.85;
    fx.sparkle(tailor.scene, new THREE.Vector3(-4.65, 2.1, -3.2), 14, ['#ffd76a', '#ffb6d3', '#ffffff']);
  }
  tailor.scoreStitch(note, 6);
  tailor.momo?.setPose?.('cheer', 1.2);
  audio.sfx('success');
  tailor.momoJump = 0.6;
  fx.confetti(tailor.scene, new THREE.Vector3(g.position.x, 3.4, -6.5), 14);
  tailor.judge('👗 成衣完成！', '#a58bea');
}

export function retryTailorSection(tailor, kind) {
  if (!tailor.practice || !tailor.playing) return false;
  const anchor = retryAnchor(tailor.chart, kind);
  if (!anchor) { tailor.judge('这一段没有可重试的内容', '#9a8290'); return false; }
  tailor.retries[anchor.kind] = (tailor.retries[anchor.kind] || 0) + 1;
  tailor.clearNotes();
  tailor.clearInputs(false);
  tailor.holding.fill(null);
  const from = Math.max(0, tailor.chart[anchor.index].time - 2 * tailor.stepDur);
  tailor.startTailorTrack(from);
  tailor.ci = anchor.index;
  tailor.time = Math.max(1, tailor.duration - from);
  tailor.sectionId = null;
  tailor.lessonIdx = -1;
  tailor.duetState = new Map(duetGroups(tailor.chart).map((grp) => [grp.id, { ...grp, hit: new Set(), failed: false }]));
  tailor.retryBadge.textContent = `练习模式 · 副歌 ${tailor.retries.chorus} / 长按 ${tailor.retries.long}`;
  tailor.judge('重试 · ' + anchor.label, '#7fc4f5');
  return true;
}

// ————————————————— 结算与复盘行 —————————————————
export function assistTailorScope(tailor) {
  const diff = tailor.difficultyDef;
  const voice = voiceLabel(tailor.voiceId, tailor.coop);
  if (tailor.endless) return `${diff.name} · ${voice}`;
  return `${diff.name}（判定 ±${Math.round(diff.hitWindow * 1000)}ms）· ${voice}`;
}

function syncTailorCraftQuality(tailor) {
  const perfect = tailor.stats?.perfect || 0;
  const good = tailor.stats?.good || 0;
  const miss = tailor.stats?.miss || 0;
  const judged = perfect + good + miss;
  const chartTotal = (tailor.total || 0) + (tailor.longTotal || 0);
  const inProgress = (tailor.ci > 0 && tailor.ci < (tailor.chart?.length || 0)) || (tailor.notes?.length || 0) > 0;
  // 有限曲的成衣评级兼顾完成度。无尽只评实际演奏，未出现的续谱不计入分母。
  const denom = Math.max(1, judged, !tailor.endless && inProgress ? chartTotal : 0);
  const accRatio = judged > 0 ? (perfect + good * 0.6) / denom : 0;
  const fullCombo = !tailor.endless && judged > 0 && miss === 0 && (!inProgress || judged >= chartTotal);
  const allPerfect = fullCombo && good === 0 && perfect > 0;
  const grade = allPerfect || (accRatio >= 0.9 && miss <= 1 && judged > 0) ? 'S'
    : accRatio >= 0.75 ? 'A'
    : accRatio >= 0.55 ? 'B' : 'C';
  const garmentQuality = (grade === 'S' || allPerfect) ? '✨ 金线包边臻品'
    : grade === 'A' ? '🎀 精工成衣' : '🧵 练习走线款';
  const comboBadge = allPerfect ? 'AP 金线完美' : fullCombo ? 'FC 全连' : '稳步走线';
  tailor.grade = grade;
  tailor.fullCombo = fullCombo;
  tailor.allPerfect = allPerfect;
  tailor.garmentQuality = garmentQuality;
  tailor.comboBadge = comboBadge;
  if (tailor.skirtGoldTrim) {
    const showGold = grade === 'S' || allPerfect;
    tailor.skirtGoldTrim.visible = showGold;
    if (showGold && tailor.skirtPart) tailor.skirtPart.visible = true;
  }
  return { grade, fullCombo, allPerfect, garmentQuality, comboBadge, acc: Math.round(accRatio * 100) };
}

export async function finishTailorSession(tailor, superFinish) {
  if (tailor.state === 'over' || tailor.paused || tailor.dead) return;
  if (!tailor.practice) return superFinish();
  tailor.state = 'over';
  tailor.stopMomoCheer?.();
  tailor.syncMomoSkill?.();
  tailor.onFinish && tailor.onFinish();
  audio.sfx('bell');
  audio.stopMusic();
  await wait(0.05);
  if (tailor.dead) return;
  tailor.hudEl.style.opacity = 0;
  tailor.hudEl.style.transition = 'opacity .3s';
  const craft = syncTailorCraftQuality(tailor);
  const lines = tailor.resultLines();
  lines.push(['本次奖励', tailor.shiftTheme ? '练习不盖章，也不结算噗灵' : '练习模式不结算噗灵']);
  const choice = await ui.resultPanel({
    title: `练习到这里 · ${craft.grade} 级`, stars: 0, record: false, lv: tailor.lv, mult: 1,
    bonus: { pct: 0, n: 0, style: { name: '练习', color: '#7fc4f5' } },
    total: 0, lines, ribbon: `练习模式 · ${craft.garmentQuality}`, next: false,
  });
  tailor.resolve(choice);
}

export function onTailorFinish(tailor) {
  tailor.clearInputs(false);
  tailor.nikki.setPose('cheer');
  const craft = syncTailorCraftQuality(tailor);
  const encore = tailor.encoreTransformed ? TAILOR_DIFFICULTIES.evalEncoreBonusBar(tailor) : null;
  const harmony = TAILOR_DIFFICULTIES.evalFabricSongHarmony(tailor);
  tailor.encoreBonus = encore;
  tailor.coutureStage = TAILOR_DIFFICULTIES.evalCoutureStage(tailor);
  tailor.fabricHarmony = harmony;
  tailor.coutureCrest = harmony.coutureCrest;
  const hands = tailor.handCount ?? tailor.sewn ?? 0;
  if (!hands && tailor.score) tailor.addScore(-tailor.score);
  if (!tailor.practice && !tailor._harmonyScored && hands >= 2 && tailor.score > 0 && harmony.harmonyBonus > 0) {
    tailor._harmonyScored = true;
    tailor.addScore(harmony.harmonyBonus);
  }
  const judgments = tailor.total + tailor.longTotal;
  const judged = tailor.stats.perfect + tailor.stats.good + tailor.stats.miss;
  if (!tailor.endless && hands >= 2 && !tailor.practice && !tailor.fcBadge && tailor.sewn >= 12 && judgments > 0 && judged === judgments && tailor.stats.miss === 0) {
    const isAP = tailor.stats.good === 0;
    tailor.fcBadge = isAP ? '👑 ALL PERFECT · AP 金线完美' : '✨ FULL COMBO · FC 全连';
    tailor.addScore(isAP ? 35 : 20);
    tailor.judge(isAP ? '👑 ALL PERFECT! +35' : '✨ FULL COMBO! +20', '#ffd76a');
  } else if (hands >= 2 && judgments === 0 && !tailor.practice && tailor.sewn >= 12 && (craft.allPerfect || craft.fullCombo)) {
    tailor.fcBadge = craft.allPerfect ? '👑 AP 金线完美' : '✨ FC 全连';
  }
  if (!tailor.practice && hands >= 2 && tailor.garments > 0 && tailor.score >= tailor.starAt?.[0]) {
    syncTailorCoutureSession(harmony.coutureCrest);
  }
  audio.stopMusic();
  return craft;
}

export function buildTailorResultLines(tailor) {
  const craft = syncTailorCraftQuality(tailor);
  const judged = tailor.stats.perfect + tailor.stats.good + tailor.stats.miss;
  const acc = judged ? Math.round((tailor.stats.perfect + tailor.stats.good * 0.6) / judged * 100) : 0;
  const songName = tailor.tutorial ? '手工教学谱' : (tailor.song?.name || '营业曲');
  const songMeta = tailor.endless || tailor.tutorial || !tailor.song ? '' : ` · ${tailor.song.bpm} BPM · ${tailor.song.duration} 秒`;
  const ratingBadge = craft.allPerfect ? `${craft.grade} · AP 金线完美` : craft.fullCombo ? `${craft.grade} · FC 全连` : `${craft.grade} 级`;
  const fab = TAILOR_DIFFICULTIES.fabrics?.[tailor.fabricId] || TAILOR_DIFFICULTIES.fabrics?.velvet;
  const stageInfo = TAILOR_DIFFICULTIES.evalCoutureStage(tailor);
  const harmony = TAILOR_DIFFICULTIES.evalFabricSongHarmony(tailor);
  tailor.coutureStage = stageInfo;
  tailor.fabricHarmony = harmony;
  tailor.coutureCrest = harmony.coutureCrest;
  const hands = tailor.handCount || 0;
  const share = Math.round(tailorAssistRate(hands, tailor.handGoal) * 100);
  const res = [
    [tailor.practice ? '练习得分' : '营业额', tailor.score],
    ['手动下针', `${hands} 颗 · 辅助 ${Math.max(0, tailor.sewn - hands)} 颗`],
    ['完美 / 良好 / 漏拍', `${tailor.stats.perfect} / ${tailor.stats.good} / ${tailor.stats.miss}`],
    ['彩金极判 (Marvelous)', `${tailor.stats.marvelous || 0} 次（🌈 极·金针 ±45ms）`],
    ['完成成衣', `${tailor.garments} 件 · 准确率 ${acc}%`],
    ['合奏判定', tailor.endless ? `共 ${judged} 次 · 良好按六成计算` : `已判 ${judged}/${tailor.total + tailor.longTotal} · 良好按六成计算`],
    ['成衣评级', ratingBadge],
    ['成衣品质', craft.garmentQuality],
    ['高定四道工序', `${stageInfo.name} (${stageInfo.pct}%) · 极针流光 ${tailor.stats.marvelous || 0} 针`],
    ['高定面料肌理', fab ? `${fab.name} · ${fab.tag}` : '丝绒华丽 · ✨华丽+15%'],
    ['面料×曲风共鸣', `${harmony.fabricName} × ${harmony.songName} · ${harmony.harmonyLabel}${tailor._harmonyScored ? ` (+${harmony.harmonyBonus})` : ''}`],
    ['高定匠心铭牌', `${harmony.coutureCrest.title} · 《${harmony.songName}》 · 评价 ${harmony.coutureCrest.bonusScore}，不另加分`],
    ['最高连击', '×' + (tailor.maxCombo || 0)],
    ['本曲', tailor.endless ? '无尽营业曲' : `${songName}${songMeta}`],
  ];
  if (tailor.assistPoints > 0) res.splice(2, 0, ['合奏分', `计入 ${share}% · 亲手缝 ${tailor.handGoal} 颗计满`]);
  if (tailor.feverHits > 0 || tailor.feverActive) {
    res.push(['华彩金梭加成', `🔥 ×1.25 加成 · 命中 ${tailor.feverHits || 0} 针`]);
  }
  const encore = tailor.encoreTransformed && (tailor.encoreBonus || TAILOR_DIFFICULTIES.evalEncoreBonusBar(tailor));
  if (encore) res.push(['返场交响加分', `${encore.badge} · 演出评价 +${encore.bonus}，不计营业额`]);
  else res.push(['返场演出', '副歌或华彩时达到 8 连击就能变装']);
  if (!tailor.endless) {
    const trial = tailor.stageTrialStatus();
    res.push(['本关高定试炼', `${trial.title} · ${trial.label}（${trial.cur}/${trial.goal}${trial.done ? ' · 已达成' : ''}）`]);
  }
  if (tailor.goldSyncs > 0 || tailor.relaySaves > 0) res.push(['同心金线 / 搭档补针', `${tailor.goldSyncs || 0} / ${tailor.relaySaves || 0} 次`]);
  if (tailor.cornerSnaps > 0 || tailor.goldStitches > 0 || tailor.shuttlePolished > 0) res.push(['✂️拐角顺裁 / ✨金线 / 金梭精修', `${tailor.cornerSnaps || 0} / ${tailor.goldStitches || 0} / ${tailor.shuttlePolished || 0} 次`]);
  if (tailor.chordSyncs || tailor.callAnswers) res.push(['双声部呼应', `和弦 ${tailor.chordSyncs} 次 · 轮答 ${tailor.callAnswers} 次`]);
  if (tailor.fcBadge) res.push(['高光评级', tailor.fcBadge]);
  const timing = summarizeTiming(tailor.timing);
  const suggestion = timingCoach(timing, tailor.stats.miss, judged);
  if (suggestion) res.splice(1, 0, ['下次试试', suggestion]);
  if (timing.count) {
    res.push(['偏差倾向', `${timing.label} · ${timingLine(timing)}`]);
    if (timing.count >= 5) res.push(['误差分布', timingBar(timing)]);
  }
  if (tailor.calibMs) res.push(['校准偏移', `${tailor.calibMs > 0 ? '+' : ''}${tailor.calibMs}ms`]);
  res.push(['辅助范围', tailor.assistScope()]);
  res.push(['刺绣边 / 裙摆', `刺绣 ${Math.min(4, tailor.longDone)}/4 · 裙摆${tailor.skirtShown ? '已成' : '未成'}`]);
  if (tailor.practice) res.push(['练习重试', `副歌 ${tailor.retries.chorus || 0} 次 · 长按小节 ${tailor.retries.long || 0} 次`]);
  return res;
}
