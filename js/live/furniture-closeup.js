// 家具拟真特写：点家具直接推近到它面前——书架分层竖放、电视换台、唱片机放歌、壁炉添柴、飘窗看天、茶盘泡茶。
// 规则与场景数据在 js/shared/furniture-closeup.js；这里只把它们落成 DOM、声音和存档写入。
// 每个场景只建一次 DOM，状态变化时改 class / CSS 变量，转盘和火苗的动画不会被重建打断。
import { S } from '../core/state.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { h } from '../core/util.js';
import { DECO } from '../data.js';
import { clockHour } from '../shared/calendar.js';
import { gameDate } from '../core/gametime.js';
import { seasonForMonth } from '../world/seasons.js';
import * as HL from '../shared/home-life-slices.js';
import * as CU from '../shared/furniture-closeup.js';
import { lastRead } from '../shared/book-shelf.js';

const reduceMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const sfx = (k) => { audio.init?.(); audio.sfx(k); };
const toggle = (el, cls, on) => el.classList.toggle(cls, !!on);
const press = (btn, on) => btn.setAttribute('aria-pressed', String(!!on));
const btn = (label, attrs, onclick, cls = 'btn alt') => h('button', { type: 'button', class: cls, ...attrs, onclick }, label);

export function createFurnitureCloseups(ctx) {
  const { ui, town, books, openReader, npcNameOf, life, saveLife, lifeToast, markFlow, canUse } = ctx;
  const amb = () => life().ambience;
  const FALLBACK_NAMES = {
    bookshelf: '木质书架', tv: '复古电视', gramophone: '复古留声机', sd_phono: '星光留声机',
    fireplace: '暖火壁炉', windowseat: '阳光飘窗', teacart: '下午茶推车', coffee: '原木茶几', sideboard: '胡桃木餐边柜',
  };
  const nameOf = (rec) => DECO[rec.e.id]?.name || FALLBACK_NAMES[rec.e.id] || rec.e.id;
  const bookState = (i) => ({ done: !!S.live?.story?.['book_done_' + i], page: Math.floor(Number(S.live?.story?.['book_pg_' + i]) || 0) });

  // 共用外框：左边是推近的家具，右边是说明与操作。cleanup 收走场景里的计时器与声音。
  function mount(key, rec, scene, side, { cleanup = [], onKey, onEscape, onBack, backLabel } = {}) {
    const body = h('div', { class: `fc-closeup fc-${key}`, 'data-closeup': key, tabindex: '-1', onkeydown: onKey }, scene, h('aside', { class: 'fc-side bento-row-card' }, ...side));
    town.face?.(rec.obj.position.x, rec.obj.position.z);
    const pending = ui._pendingModalBack; if (pending) ui._pendingModalBack = null;
    const modal = ui.modal(body, {
      ribbon: '居家', cls: 'live-modal fc-modal', onEscape,
      onBack: onBack || pending?.onBack, backLabel: backLabel || pending?.backLabel,
      onClose: () => cleanup.forEach((fn) => fn()),
    });
    globalThis.requestAnimationFrame?.(() => (body.querySelector('[data-fc-focus]') || body).focus?.({ preventScroll: true }));
    return { body, modal };
  }
  const sideHead = (rec, sub) => [h('h2', { class: 'fc-title' }, nameOf(rec)), h('p', { class: 'fc-sub' }, sub)];

  // ——— 书架：一屏一层，上下滑动换层，点书脊把书抽出来，再点一次翻开 ———
  function shelf(rec) {
    const layers = CU.shelfLayers(books);
    const layerOfBook = (i) => Math.max(0, layers.findIndex((l) => l.books.some((b) => b.index === i)));
    // 打开时停在最后读过的那本书所在的一层，书已经抽出一半，方便“接着读”。
    let picked = lastRead(S)?.book ?? null;
    let layer = picked === null ? 0 : layerOfBook(picked);
    let drag = null, suppressClick = false, opening = false;

    const spines = new Map();
    const sections = layers.map((l) => h('section', { class: 'fc-shelf-layer', 'data-shelf-layer': l.index, 'aria-label': l.label },
      h('div', { class: 'fc-shelf-row' },
        ...l.books.map((b) => {
          const shape = CU.spineShape(b), st = bookState(b.index);
          const el = h('button', {
            type: 'button', class: `fc-spine band-${shape.band}`, 'data-shelf-book': b.index, 'data-book-id': b.id,
            'aria-label': `${b.title}${st.done ? '，已读完' : st.page ? `，读到第 ${st.page + 1} 页` : ''}`,
            style: { '--spine': b.spineColor || '#8d6e63', '--h': shape.height + '%', '--w': shape.width + 'rem' },
            onclick: () => { if (suppressClick) return; picked === b.index ? open() : pick(b.index); },
          }, h('span', { class: 'fc-spine-title' }, b.shortTitle || b.title), h('i', { class: 'fc-spine-foot' }, b.category === 'novel' ? '长篇' : '随笔'),
          st.done ? h('i', { class: 'fc-spine-star', 'aria-hidden': 'true' }, '★') : st.page ? h('i', { class: 'fc-spine-mark', 'aria-hidden': 'true' }) : null);
          spines.set(b.index, el);
          return el;
        }),
        h('i', { class: `fc-trinket t-${CU.SHELF_TRINKETS[l.index % CU.SHELF_TRINKETS.length]}`, 'aria-hidden': 'true' })),
      h('div', { class: 'fc-shelf-board', 'aria-hidden': 'true' }),
      h('span', { class: 'fc-shelf-plate' }, l.label)));
    const view = h('div', {
      class: 'fc-shelf-view', 'data-shelf-view': '',
      onscroll: () => { const i = Math.round(view.scrollTop / Math.max(1, view.clientHeight)); if (i !== layer && layers[i]) { layer = i; paintRail(); } },
      onpointerdown: (e) => { if (e.pointerType !== 'mouse' || e.button !== 0) return; drag = { y: e.clientY, top: view.scrollTop, moved: false }; },
      onpointermove: (e) => {
        if (!drag) return;
        const dy = e.clientY - drag.y;
        if (!drag.moved && Math.abs(dy) < 6) return;
        drag.moved = true; view.classList.add('dragging'); view.scrollTop = drag.top - dy;
      },
      onpointerup: () => endDrag(), onpointercancel: () => endDrag(), onpointerleave: () => endDrag(),
    }, ...sections);
    function endDrag() {
      if (!drag) return;
      const moved = drag.moved; drag = null; view.classList.remove('dragging');
      if (!moved) return;
      suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
      goLayer(Math.round(view.scrollTop / Math.max(1, view.clientHeight)));
    }
    const upBtn = btn('▲', { class: 'btn alt fc-rail-step', 'data-shelf-up': '', 'aria-label': '上一层' }, () => goLayer(layer - 1));
    const downBtn = btn('▼', { class: 'btn alt fc-rail-step', 'data-shelf-down': '', 'aria-label': '下一层' }, () => goLayer(layer + 1));
    const dots = layers.map((l) => h('button', { type: 'button', class: 'fc-rail-dot', 'data-shelf-goto': l.index, 'aria-label': l.label, onclick: () => goLayer(l.index) }, String(l.index + 1)));
    const layerName = h('p', { class: 'fc-rail-name', 'aria-live': 'polite' });
    const card = h('div', { class: 'fc-book-card bento-tile', 'data-shelf-card': '' });
    const openBtn = btn('翻开这本', { class: 'btn fc-cta', 'data-shelf-open': '', 'data-fc-focus': '' }, () => open());
    // 层数导轨钉在书柜右侧的木板上，和书格一起看，像柜子自带的楼层牌。
    const cabinet = h('div', { class: 'fc-scene fc-shelf-cabinet' }, h('div', { class: 'fc-shelf-crown', 'aria-hidden': 'true' }), view,
      h('div', { class: 'fc-shelf-plinth', 'aria-hidden': 'true' }), h('div', { class: 'fc-rail' }, upBtn, h('div', { class: 'fc-rail-dots' }, ...dots), downBtn));
    const side = [...sideHead(rec, '上下滑动书架换一层，点书脊把书抽出来'), layerName, card, openBtn];

    function paintRail() {
      dots.forEach((d, i) => { toggle(d, 'on', i === layer); press(d, i === layer); });
      upBtn.setAttribute('aria-disabled', String(layer <= 0)); downBtn.setAttribute('aria-disabled', String(layer >= layers.length - 1));
      layerName.textContent = layers[layer]?.label || '';
    }
    function paintCard() {
      spines.forEach((el, i) => { toggle(el, 'out', i === picked); press(el, i === picked); });
      const b = books[picked];
      if (!b) { card.replaceChildren(h('p', { class: 'fc-line' }, '还没挑书。看看这一层的书脊吧。')); openBtn.setAttribute('aria-disabled', 'true'); return; }
      const st = bookState(picked);
      card.replaceChildren(
        h('b', { class: 'fc-book-title' }, b.title),
        h('span', { class: 'fc-line' }, `${b.category === 'novel' ? '长篇' : '随笔'} · ${b.wordCountLabel || ''} · 相关：${npcNameOf(b.relatedNpc)}`),
        h('span', { class: 'fc-line fc-num' }, st.done ? '★ 已读完，可以再翻一遍' : st.page ? `书签夹在第 ${st.page + 1}/${b.pages.length} 页` : `共 ${b.pages.length} 页，还没翻开过`),
        ...(b.summary ? [h('span', { class: 'fc-line fc-clamp' }, b.summary)] : []));
      openBtn.removeAttribute('aria-disabled');
      openBtn.textContent = st.page && !st.done ? '接着读' : '翻开这本';
    }
    function pick(i) {
      picked = i; sfx('paper'); paintCard();
      const want = layerOfBook(i); if (want !== layer) goLayer(want);
    }
    function goLayer(i) {
      if (!layers[i]) { ui.toast(i < 0 ? '已经是最上面一层了' : '已经是最下面一层了'); return; }
      if (i !== layer) sfx('tab');
      layer = i; paintRail();
      view.scrollTo?.({ top: sections[i].offsetTop, behavior: reduceMotion() ? 'auto' : 'smooth' });
    }
    function open() {
      if (opening) return;
      if (!books[picked]) { ui.toast('先点一本书的书脊'); return; }
      opening = true; sfx('page'); spines.get(picked)?.classList.add('pulling'); town.act?.('carry', 0.4);
      const bookId = books[picked].id;
      setTimeout(() => {
        if (handle.modal.close(true) === false) { opening = false; return; }
        // 放回去时回到书架，停在最后读的那本（阅读器里可能换过书）。
        openReader({ initialBookId: bookId, source: 'bookshelf', rec, onBack: () => shelf(rec), backLabel: '书架' });
      }, reduceMotion() ? 0 : 260);
    }
    const onKey = (e) => {
      if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); goLayer(layer - 1); return; }
      if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); goLayer(layer + 1); return; }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const row = layers[layer].books, cur = row.findIndex((b) => b.index === picked);
      const next = row[(cur < 0 ? 0 : cur + (e.key === 'ArrowRight' ? 1 : -1) + row.length) % row.length];
      e.preventDefault(); pick(next.index); spines.get(next.index)?.focus?.({ preventScroll: true });
    };
    paintRail(); paintCard();
    const handle = mount('shelf', rec, cabinet, side, { onKey });
    globalThis.requestAnimationFrame?.(() => { view.scrollTop = sections[layer]?.offsetTop || 0; });
    return handle.modal;
  }

  // ——— 电视：旋钮换台，屏幕切台时闪一下雪花 ———
  function tv(rec) {
    const timers = [];
    let lineIdx = 0;
    const show = h('div', { class: 'fc-tv-show' }), screen = h('div', { class: 'fc-tv-screen', 'data-tv-screen': '' }, show, h('i', { class: 'fc-tv-scan', 'aria-hidden': 'true' }));
    const knob = h('button', { type: 'button', class: 'fc-tv-knob', 'data-tv-knob': '', 'aria-label': '转旋钮换到下一个台', onclick: () => {
      const list = HL.TV_CHANNELS, i = list.findIndex((c) => c.id === amb().tv);
      tune(list[(i + 1) % list.length].id);
    } });
    const power = h('button', { type: 'button', class: 'fc-tv-power', 'data-tv-power': '', 'aria-label': '电源', onclick: () => tune(amb().tv ? CU.TV_OFF : HL.TV_CHANNELS[0].id) });
    const scene = h('div', { class: 'fc-scene fc-tv-set' },
      h('div', { class: 'fc-tv-body' }, screen, h('div', { class: 'fc-tv-panel' }, knob, h('i', { class: 'fc-tv-grille', 'aria-hidden': 'true' }), power)),
      h('div', { class: 'fc-tv-stand', 'aria-hidden': 'true' }));
    const chans = HL.TV_CHANNELS.map((c) => btn(c.label, { 'data-tv-channel': c.id }, () => tune(c.id), 'btn alt bento-tile'));
    const powerBtn = btn('', { 'data-tv-power-toggle': '', 'data-fc-focus': '' }, () => tune(amb().tv ? CU.TV_OFF : HL.TV_CHANNELS[0].id));
    const side = [...sideHead(rec, '转旋钮或直接点频道'), h('div', { class: 'fc-choices' }, ...chans), powerBtn];

    function paint() {
      const id = amb().tv, ch = id ? HL.tvChannel(id) : null;
      toggle(screen, 'on', !!ch); press(power, !!ch); press(powerBtn, !!ch);
      powerBtn.textContent = ch ? '关掉电视' : '打开电视';
      chans.forEach((b) => press(b, b.dataset.tvChannel === id));
      knob.style.setProperty('--knob', CU.tvKnobAngle(HL.TV_CHANNELS, id) + 'deg');
      show.replaceChildren(...(ch ? [h('b', { class: 'fc-tv-logo' }, ch.label), h('p', { class: 'fc-tv-line', 'data-tv-line': '' }, ch.lines[lineIdx % ch.lines.length])] : []));
    }
    function tune(id) {
      if (!screen.isConnected || !canUse(rec)) return;
      amb().tv = id; lineIdx = 0;
      if (id) lifeToast(markFlow('tv'));
      saveLife(); sfx(id ? 'tab' : 'close');
      if (id && !reduceMotion()) { screen.classList.add('static'); setTimeout(() => screen.classList.remove('static'), 360); }
      paint();
    }
    timers.push(setInterval(() => { if (!amb().tv) return; lineIdx++; paint(); }, 3600));
    paint();
    return mount('tv', rec, scene, side, { cleanup: [() => timers.forEach(clearInterval)] }).modal;
  }

  // ——— 唱片机 / 八音盒：挑唱片，放下唱臂，真的奏出一段旋律 ———
  function record(rec) {
    const box = rec.e.id === 'musicbox';
    let playing = false, pausedBgm = false, elapsed = 0, beat = null, clock = null;
    const disc = h('div', { class: 'fc-disc', 'aria-hidden': 'true' }, h('i', { class: 'fc-disc-label' }));
    const arm = h('i', { class: 'fc-tonearm', 'aria-hidden': 'true' });
    const scene = h('div', { class: `fc-scene fc-deck${box ? ' is-box' : ''}` }, h('div', { class: 'fc-platter' }, disc), arm,
      box ? h('i', { class: 'fc-box-lid', 'aria-hidden': 'true' }) : h('i', { class: 'fc-horn', 'aria-hidden': 'true' }));
    const sleeves = HL.MUSIC_TRACKS.map((t) => h('button', { type: 'button', class: 'fc-sleeve bento-tile', 'data-record-track': t.id, style: { '--sleeve': CU.recordLook(t.id).sleeve }, onclick: () => choose(t.id) }, h('span', {}, t.label)));
    const time = h('span', { class: 'fc-num fc-record-time', 'aria-live': 'off' });
    const bar = h('i', { class: 'fc-record-bar' });
    const playBtn = btn('', { class: 'btn fc-cta', 'data-record-play': '', 'data-fc-focus': '' }, () => (playing ? stop() : play()));
    const side = [...sideHead(rec, box ? '挑一支曲子，打开盖子它就转起来' : '从唱片箱里抽一张，放下唱臂'),
      h('div', { class: 'fc-crate' }, ...sleeves), h('div', { class: 'fc-record-progress' }, bar), time, playBtn];

    const track = () => HL.musicTrack(amb().music || HL.MUSIC_TRACKS[0].id);
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    function paint() {
      const t = track(), look = CU.recordLook(t.id);
      disc.style.setProperty('--sleeve', look.sleeve);
      toggle(scene, 'playing', playing); press(playBtn, playing);
      playBtn.textContent = playing ? '抬起唱臂' : `放「${t.label}」`;
      sleeves.forEach((s) => press(s, s.dataset.recordTrack === t.id));
      time.textContent = `${fmt(elapsed)} / ${fmt(t.seconds)}`;
      bar.style.setProperty('--p', String(Math.min(1, elapsed / t.seconds)));
    }
    function choose(id) { const was = playing; if (was) stop(true); amb().music = id; saveLife(); sfx('paper'); if (was) play(); else paint(); }
    function play() {
      const t = track(), look = CU.recordLook(t.id), step = 60000 / look.bpm / 2;
      if (!amb().music) { amb().music = t.id; saveLife(); }
      // 唱片走音乐总线，受音乐音量控制；只恢复自己暂停掉的背景乐。
      audio.init?.(); pausedBgm = !audio.musicPaused; if (pausedBgm) audio.pauseMusic?.();
      playing = true; elapsed = 0; let n = 0;
      beat = setInterval(() => { if (audio.running && !audio.suspended) audio.tone({ instrument: 'mallet', f: CU.noteHz(look.notes[n++ % look.notes.length]), t: audio.now() + 0.01, dur: 0.32, vol: 0.09, out: audio.performance }); }, step);
      clock = setInterval(() => { if (audio.suspended) return; elapsed++; if (elapsed >= t.seconds) { stop(); lifeToast('一面放完了，唱针轻轻抬了起来'); } else paint(); }, 1000);
      feel.cue('warm_chime'); paint();
    }
    function stop(silent) {
      clearInterval(beat); clearInterval(clock); beat = clock = null;
      if (!playing) return;
      playing = false;
      if (pausedBgm) { pausedBgm = false; audio.resumeMusic?.(); }
      if (!silent) { sfx('tab'); paint(); }
    }
    paint();
    return mount('record', rec, scene, side, { cleanup: [() => stop(true)] }).modal;
  }

  // ——— 壁炉：添柴让火变旺，放着不管会慢慢退回余烬 ———
  function hearth(rec) {
    let level = 1, decay = null;
    const sparks = h('i', { class: 'fc-sparks', 'aria-hidden': 'true' });
    const firebox = h('div', { class: 'fc-firebox', 'data-fire-level': level },
      h('i', { class: 'fc-log l1' }), h('i', { class: 'fc-log l2' }), h('i', { class: 'fc-log l3' }),
      h('i', { class: 'fc-flame f1' }), h('i', { class: 'fc-flame f2' }), h('i', { class: 'fc-flame f3' }), sparks);
    const scene = h('div', { class: 'fc-scene fc-hearth-wall' },
      h('div', { class: 'fc-mantel', 'aria-hidden': 'true' }, h('i', { class: 'fc-candle' }), h('i', { class: 'fc-clock' }), h('i', { class: 'fc-candle' })),
      h('div', { class: 'fc-hearth-arch' }, firebox), h('i', { class: 'fc-hearth-glow', 'aria-hidden': 'true' }));
    const state = h('p', { class: 'fc-line bento-stat-bar', 'aria-live': 'polite' });
    const logBtn = btn('添一根柴', { class: 'btn fc-cta', 'data-fire-log': '', 'data-fc-focus': '' }, () => {
      if (level >= CU.FIRE_LEVELS.length - 1) { ui.toast('火已经够旺了，再添就要冒烟了'); return; }
      level = CU.fireAfterLog(level); sfx('sizzle'); feel.cue('warm_chime'); restartDecay(); paint();
    });
    const pokeBtn = btn('拨一拨炭', { 'data-fire-poke': '' }, () => {
      sfx('chop'); sparks.classList.remove('burst'); void sparks.offsetWidth; sparks.classList.add('burst');
      if (level === 0) { level = 1; restartDecay(); paint(); lifeToast('拨开灰，底下的炭又红起来了'); }
    });
    const warmBtn = btn('', { 'data-fire-warm': '' }, () => {
      amb().fire = !amb().fire; saveLife(); sfx(amb().fire ? 'pop' : 'tab');
      if (amb().fire) { town.act?.('cheer', 0.5); lifeToast(HL.fireGlow(true)); }
      paint();
    });
    const side = [...sideHead(rec, '添柴、拨炭，或者坐近一点'), state, logBtn, pokeBtn, warmBtn];
    function restartDecay() { clearInterval(decay); decay = setInterval(() => { if (level > 0) { level--; paint(); } }, 20000); }
    function paint() {
      const info = CU.FIRE_LEVELS[level];
      firebox.dataset.fireLevel = String(level);
      state.textContent = `${info.label}：${info.line}`;
      logBtn.setAttribute('aria-disabled', String(level >= CU.FIRE_LEVELS.length - 1));
      warmBtn.textContent = amb().fire ? '往后退一点' : '靠近取暖'; press(warmBtn, amb().fire); toggle(scene, 'near', amb().fire);
    }
    restartDecay(); paint();
    return mount('hearth', rec, scene, side, { cleanup: [() => clearInterval(decay)] }).modal;
  }

  // ——— 飘窗：窗外是此刻的游戏时间与季节 ———
  function windowSeat(rec) {
    const hour = clockHour(S.clock || 0), sky = CU.windowSky(hour);
    const season = seasonForMonth(gameDate().month), drift = CU.SEASON_DRIFT[season] || CU.SEASON_DRIFT.spring;
    let curtains = true, fogTimer = null;
    const fog = h('i', { class: 'fc-fog', 'aria-hidden': 'true' });
    const pane = h('div', { class: `fc-window-sky sky-${sky.id}`, style: { '--sky-top': sky.top, '--sky-bottom': sky.bottom } },
      h('i', { class: `fc-orb ${sky.body}`, 'aria-hidden': 'true' }), h('i', { class: 'fc-cloud c1' }), h('i', { class: 'fc-cloud c2' }),
      ...Array.from({ length: 7 }, (_, i) => h('i', { class: `fc-drift p-${drift.particle}`, style: { '--i': i }, 'aria-hidden': 'true' })), fog);
    const scene = h('div', { class: 'fc-scene fc-window-frame' }, pane, h('i', { class: 'fc-sash', 'aria-hidden': 'true' }),
      h('i', { class: 'fc-curtain left', 'aria-hidden': 'true' }), h('i', { class: 'fc-curtain right', 'aria-hidden': 'true' }),
      h('div', { class: 'fc-sill', 'aria-hidden': 'true' }, h('i', { class: 'fc-cushion' }), h('i', { class: 'fc-mug' })));
    const clockText = `${sky.label} ${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
    const curtainBtn = btn('', { class: 'btn alt bento-tile', 'data-window-curtain': '' }, () => { curtains = !curtains; sfx('brush'); paint(); });
    const leanBtn = btn('', { class: 'btn fc-cta', 'data-window-lean': '', 'data-fc-focus': '' }, () => {
      amb().window = !amb().window; saveLife(); sfx('tab');
      lifeToast(amb().window ? `靠在窗边。${HL.windowViewLine(sky.id === 'night' ? 'low' : 'high')}` : '从窗边坐直了');
      paint();
    });
    const breathBtn = btn('对着玻璃呵口气', { class: 'btn alt bento-tile', 'data-window-breath': '' }, () => {
      sfx('whoosh'); fog.classList.add('on'); clearTimeout(fogTimer);
      fogTimer = setTimeout(() => fog.classList.remove('on'), 2600);
    });
    const side = [...sideHead(rec, `${clockText} · ${drift.line}`), leanBtn, curtainBtn, breathBtn];
    function paint() {
      toggle(scene, 'open', curtains); curtainBtn.textContent = curtains ? '拉上窗帘' : '拉开窗帘'; press(curtainBtn, !curtains);
      leanBtn.textContent = amb().window ? '离开窗边' : '靠在窗边看一会儿'; press(leanBtn, amb().window); toggle(scene, 'lean', amb().window);
    }
    paint();
    return mount('window', rec, scene, side, { cleanup: [() => clearTimeout(fogTimer)] }).modal;
  }

  // ——— 茶盘：一步一步泡一壶，倒进杯里的颜色跟茶叶走 ———
  function tea(rec) {
    let leaf = CU.TEA_LEAVES[0].id, step = 0, waiting = null;
    const cup = h('i', { class: 'fc-cup', 'aria-hidden': 'true' }, h('i', { class: 'fc-cup-liquor' }));
    const pot = h('i', { class: 'fc-teapot', 'aria-hidden': 'true' }, h('i', { class: 'fc-teapot-lid' }));
    const scene = h('div', { class: 'fc-scene fc-tea-tray' }, pot, cup, h('i', { class: 'fc-steam s1' }), h('i', { class: 'fc-steam s2' }), h('i', { class: 'fc-tea-tin', 'aria-hidden': 'true' }));
    const brewing = () => step > 0 && step < CU.TEA_STEPS.length;
    const leaves = CU.TEA_LEAVES.map((t) => btn(t.label, { class: 'btn alt bento-tile', 'data-tea-leaf': t.id }, () => {
      if (brewing()) { ui.toast('这一壶已经在泡了，喝完再换茶叶'); return; }
      leaf = t.id; step = 0; sfx('pick'); paint();
    }));
    const steps = CU.TEA_STEPS.map((s) => h('li', { 'data-tea-step-item': s.id }, s.label));
    const note = h('p', { class: 'fc-line', 'aria-live': 'polite' });
    const go = btn('', { class: 'btn fc-cta', 'data-tea-step': '', 'data-fc-focus': '' }, () => advance());
    const side = [...sideHead(rec, '选好茶叶，按顺序慢慢来'), h('div', { class: 'fc-choices' }, ...leaves), h('ol', { class: 'fc-steps' }, ...steps), note, go];

    function paint() {
      const t = CU.teaLeaf(leaf), cur = CU.TEA_STEPS[step];
      leaves.forEach((b) => { press(b, b.dataset.teaLeaf === leaf); b.setAttribute('aria-disabled', String(brewing() && b.dataset.teaLeaf !== leaf)); });
      steps.forEach((li, i) => { toggle(li, 'done', i < step); toggle(li, 'now', i === step); });
      scene.style.setProperty('--liquor', t.liquor); scene.style.setProperty('--fill', String(CU.teaFillAt(step)));
      toggle(scene, 'steaming', step >= 2); toggle(scene, 'pouring', waiting === 'serve');
      go.setAttribute('aria-disabled', String(!!waiting));
      go.textContent = waiting ? '等一会儿……' : cur ? cur.verb : '再泡一壶';
      note.textContent = step >= CU.TEA_STEPS.length ? `${t.label}：${t.note}。` : t.note;
    }
    function advance() {
      if (waiting) { ui.toast('茶还在闷着，别急'); return; }
      if (step >= CU.TEA_STEPS.length) { step = 0; sfx('tab'); paint(); return; }
      const cur = CU.TEA_STEPS[step];
      sfx(cur.id === 'sip' ? 'ok' : 'water');
      if (cur.id === 'serve' && !reduceMotion()) { waiting = 'serve'; paint(); waitThen(700); return; }
      if (cur.waitMs) { waiting = cur.id; paint(); waitThen(reduceMotion() ? 200 : cur.waitMs); return; }
      finish(cur);
    }
    function waitThen(ms) { const cur = CU.TEA_STEPS[step]; setTimeout(() => { if (!waiting) return; waiting = null; finish(cur); }, ms); }
    function finish(cur) {
      step++;
      if (cur.id === 'sip' && note.isConnected && canUse(rec)) {
        const progress = markFlow('tea');
        saveLife(); feel.cue('warm_chime'); town.act?.('carry', 0.5);
        lifeToast(progress || `喝了一口${CU.teaLeaf(leaf).label}，肩膀松下来了`);
      }
      paint();
    }
    paint();
    return mount('tea', rec, scene, side, { cleanup: [() => { waiting = null; }] }).modal;
  }

  const SCENES = { shelf, tv, record, hearth, window: windowSeat, tea };
  return {
    has: (id) => !!CU.closeupOf(id),
    open: (rec) => { const scene = SCENES[CU.closeupOf(rec.e.id)]; return scene ? !!scene(rec) : false; },
  };
}
