// 比赛只在自己的试衣间内编辑。未购买的试穿在离开时原样退回，只有明确「穿上」才写入衣橱。
import {
  styleContestTheme, styleContestOutfit, autoStyleContestOutfit, hasStyleContestReward, claimStyleContest, recordContestResult,
} from '../shared/style-contest.js';
import { contestFitting } from '../shared/style-contest-plan.js';
import { fittingPage, criteriaPage, runwayPage, albumPage } from './style-contest-pages.js';
import { contestRunway } from './style-contest-runway.js';

const pages = [
  ['fit', '改搭', fittingPage], ['brief', '场合与挑战', criteriaPage],
  ['show', '节拍走台', runwayPage], ['album', '作品册', albumPage],
];
const occasions = { tea: 'tea', forest: 'trip', gala: 'date', harbor: 'trip', bakery: 'work' };
const coverIndex = { tea: 0, forest: 1, gala: 3, harbor: 4, bakery: 5 };

export function openWardrobeContestPanel(w, deps, section = 'fit') {
  if (!w.canEditOutfit()) return false;
  w.workModal?.close(true);
  const { S, h, ui, CATS, STYLES, audio, outfitToLook, save, dailyFunKey, navigateButtonGrid } = deps;
  const theme = styleContestTheme(S), day = dailyFunKey(S);
  const original = { ...S.outfit }, entry = { preview: { ...w.preview }, sel: w.sel, trialSet: w.trialSet };
  const stageFocus = document.activeElement;
  const same = (a, b) => CATS.every(({ id }) => a?.[id] === b?.[id]);
  const look = () => styleContestOutfit(S, w.preview);
  const showLook = () => {
    w.char.setLook(outfitToLook(w.preview, { fabricThumb: S.dye?.dressPrints?.[w.preview.dress]?.thumb }));
    w.applyMaterialMood?.();
  };
  const initial = look();
  const omitted = CATS.filter(({ id }) => initial[id] !== entry.preview[id]);
  const fallback = omitted.length === 1 ? omitted[0].name : omitted.length + ' 件';
  const themeHint = `主推 ${STYLES[theme.main].name} · 次选 ${STYLES[theme.sub].name}`;
  const zoomed = w.stageZoomed, bearing = w.spin;
  if (w.subject === 'momo') w.setSubject('nikki');
  if (zoomed) w.toggleStageZoom(false);
  if (w.holder) w.faceStage(.18);
  w.preview = initial;
  w.trialSet = null;
  showLook();
  const body = h('div', { class: 'contest-panel', 'data-style-contest-theme': theme.id });
  let modal, closed = false, page = section, previous = null, equipped = false;
  let plan = contestFitting(S, initial);
  let slot = plan.best?.item.cat || plan.idea?.item.cat || 'dress';
  const runner = contestRunway(w, deps, key => render(key));
  const valid = () => {
    if (closed || w.workModal !== modal || !w.canEditOutfit()) return false;
    if (dailyFunKey(S) === day) return true;
    modal.close(true);
    ui.toast('小镇已进入新的一天，请重新打开今日搭配赛');
    return false;
  };
  const activate = action => e => {
    if (e?.currentTarget && !body.contains(e.currentTarget)) return;
    if (valid()) action(e);
  };
  const button = (key, label, action, opts = {}) => {
    const { cls, value = '', disabled, pressed, title, styleKey } = opts;
    const attr = styleKey || 'data-contest-' + key;
    return h('button', {
      type: 'button', class: cls || '', [attr]: value, disabled, title,
      'aria-pressed': pressed === undefined ? null : String(pressed),
      onclick: activate(action),
    }, label);
  };
  const toPage = id => {
    if (page === id) return;
    if (runner.running) runner.stop();
    page = id; audio.sfx('tab'); render('tab', id);
  };
  const choose = id => { slot = id; audio.sfx('tab'); render('slot', id); };
  const use = (outfit, persist = false, focusKey = 'slot') => {
    runner.stop();
    previous = look();
    w.preview = styleContestOutfit(S, outfit);
    w.trialSet = null;
    w.sel = w.preview[w.cat] || w.preview.dress;
    if (persist) {
      Object.assign(S.outfit, w.preview);
      equipped = true;
      save();
    }
    showLook();
    w.twirl();
    audio.sfx('equip');
    plan = contestFitting(S, w.preview);
    page = 'fit';
    render(focusKey, focusKey === 'slot' ? slot : '');
  };
  const undo = () => use(previous || S.outfit);
  const apply = () => use(look(), true);
  const themeWear = () => use(autoStyleContestOutfit(S, w.preview), true, 'auto');
  const tryStore = item => {
    if (!item || item.only || S.owned.includes(item.id)) return;
    modal.close(true);
    if (w.mode !== 'shop') { w.gotoBoutique({ cat: item.cat, sel: item.id }); return; }
    if (w.toolsEl && !w.toolsEl.hidden) w.toggleTools(false, { silent: true });
    w.cat = item.cat; w.styleFilter = 'all'; w.renderTabs(); w.pick(item);
    w.grid.querySelector('.item.sel')?.scrollIntoView({ block: 'nearest' });
  };
  const claim = () => {
    if (runner.running) return;
    const outfit = look(), result = claimStyleContest(S, outfit, day);
    if (!result.ok) return;
    const { rank, reward, pts } = result;
    deps.addCoins(reward, 'fun'); save();
    // 刚走完三拍的作品已经记过一场，领取同一作品的奖金不重复累计。
    if (runner.result?.pts !== pts || !same(plan.outfit, outfit)) recordContestResult(theme.id, pts, S, { rank, pts, outfit });
    modal.close(true); w.twirl(); audio.sfx('fanfare');
    deps.fx.confetti(w.scene, new deps.THREE.Vector3(0, 2.6, .5), 38);
    ui.toast(`搭配赛 ${rank} 级 · ${pts} 分，评审奖金 +${reward} 噗灵`, { icon: deps.coinIco(), kind: 'live-reward' });
  };
  const start = () => {
    if (runner.running) return;
    page = 'show'; runner.start(); render('strike');
  };
  const store = () => {
    if (!same(look(), plan.outfit)) return;
    const entries = S.wardrobeBook?.album?.entries || [];
    if (entries.some(entry => same(entry.outfit, plan.outfit))) return;
    const name = `${theme.title}·${plan.score.rank}${plan.score.pts}`;
    if (!w.saveAlbumEntry({ name, occasion: occasions[theme.id], cover: deps.ALBUM_COVERS[coverIndex[theme.id]] })) return;
    audio.sfx('equip'); ui.toast('已存入穿搭册，随时可以再穿一次'); render('album');
  };
  const openAlbum = () => {
    modal.close(true);
    ui.withBack(() => w.contestPanel('album'), '搭配赛', () => w.atelierPanel('album'));
  };
  const readBook = async id => {
    const back = w._returnBack, game = w.game, mode = w.mode;
    modal.close(true);
    await game.closeWardrobe({ skipReturn: true });
    if (deps.S !== S || w.active) return;
    const reopen = () => game.openWardrobe(mode);
    const onBack = () => back ? ui.withBack(back.onBack, back.backLabel, reopen) : reopen();
    ui.bookPanel({ cur: 'set', selId: id, focusSelector: `[data-bk-item="${id}"]`, onBack, backLabel: mode === 'shop' ? '搭配小屋' : '我的衣橱' });
  };
  const render = (focusKey, focusValue = '') => {
    const { score, outfit } = plan;
    const claimed = hasStyleContestReward(S), entries = S.wardrobeBook?.album?.entries || [];
    const ctx = {
      deps, button, plan, slot, use, choose, tryStore, undo, apply, activate, start, runner, toPage,
      entries, store, openAlbum, readBook: ui.bookPanel && readBook, changed: !same(S.outfit, outfit),
      saved: entries.some(entry => same(entry.outfit, outfit)),
      original: same(original, S.outfit) ? null : () => use(original, true),
    };
    const panels = pages.map(([id, title, make]) => h('div', {
      class: 'contest-page', 'data-contest-page': id, hidden: id !== page, 'aria-label': title,
    }, make(ctx)));
    const tabKey = e => { if (navigateButtonGrid(e)) document.activeElement?.click(); };
    const keyGroup = e => {
      const row = e.target.closest('.contest-slots,.contest-row,.contest-keeps,.contest-choices');
      if (row) navigateButtonGrid(e, row);
    };
    body.replaceChildren(
      h('header', { class: 'contest-head' },
        h('div', {}, h('b', {}, theme.title),
          h('small', {}, omitted.length && !previous ? `未购${fallback}按原搭计分` : themeHint)),
        h('strong', { 'data-style-contest-score': '', 'aria-live': 'polite' }, `${ctx.changed ? '试搭' : '身上'} · ${score.rank} 级（${score.pts} 分）`)),
      h('div', { class: 'contest-tabs', 'aria-label': '搭配赛内容', onkeydown: tabKey },
        pages.map(([id, title]) => button('tab', title, () => toPage(id), { value: id, pressed: page === id }))),
      h('div', { class: 'contest-scroll', onkeydown: keyGroup }, panels),
      h('div', { class: 'contest-cta', onkeydown: navigateButtonGrid },
        button('auto', '一键按主题穿上', themeWear, { disabled: runner.running, styleKey: 'data-style-contest-auto' }),
        button('claim', claimed ? '今日已领奖' : `按此搭配领奖 +${score.reward} 噗灵`, claim,
          { cls: 'rose', disabled: claimed || runner.running, styleKey: 'data-style-contest-claim' })));
    if (!focusKey) return;
    const selector = focusKey === 'auto' ? '[data-style-contest-auto]' : `[data-contest-${focusKey}="${focusValue}"]`;
    body.querySelector?.(selector)?.focus?.({ preventScroll: true });
  };
  const close = () => {
    closed = true; runner.stop();
    if (w.workModal !== modal) return;
    w.workModal = w.contestView = null;
    w.el?.classList?.remove('in-contest');
    if (!w.canEditOutfit()) return;
    if (!equipped) Object.assign(w, entry);
    else { w.preview = { ...S.outfit }; w.sel = w.preview[w.cat]; w.trialSet = null; }
    if (zoomed) w.toggleStageZoom(true);
    if (w.holder) w.faceStage(bearing);
    showLook();
    w.renderGrid(); w.renderFoot(); w.renderStyles(); w.syncStageOffset?.();
    stageFocus?.focus?.({ preventScroll: true });
  };
  render();
  modal = ui.modal(body, {
    ribbon: '今日搭配赛', cls: 'contest-modal', veilCls: 'contest-veil', clear: true, keep3d: true,
    onClose: close, onVeilPress: () => { if (valid() && !runner.running) w.stepStageSpin(); },
    onEscape: () => {
      if (!runner.running) return false;
      runner.stop(); render('walk'); return true;
    },
  });
  w.workModal = modal;
  w.contestView = { box: modal.box, tick: dt => { if (runner.running && valid()) runner.tick(dt); } };
  w.el.classList?.add('in-contest'); w.syncStageOffset?.();
  return modal;
}
