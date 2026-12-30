import { audio } from '../../core/audio.js';
import { S, bus, visitLocked } from '../../core/state.js';
import { h } from '../../core/util.js';
import { createBandPlayer } from '../../core/band-player.js';
import { BANDSTAND } from '../../shared/bandstand-site.js';
import { arrangeSong, bandVoices, scoreError, songOf } from '../../shared/band-music.js';
import { navigateButtonGrid } from '../components/actions.js';
import { scoreSheet } from './score.js';
import { albumPage } from './album.js';
import { echoPage } from './echo.js';
import { performSong } from './show.js';

const pages = { score:'编曲', echo:'听音回奏', album:'乐谱夹' };

function draftFor(source) {
  const lead = arrangeSong('peach', bandVoices(source));
  return {
    source, score:lead, original:lead, history:[], label:'', slot:null, demo:false, half:0, pitch:1, drum:1, row:0,
    get changed() {
      const {score, original} = this;
      return score.theme !== original.theme || score.tempo !== original.tempo ||
        score.lanes.some((line, i) => line !== original.lanes[i]);
    }
  };
}

function draftStatus(draft) {
  if (draft.demo) return '示范曲 · 可改编';
  if (draft.slot !== null) return draft.label + (draft.changed ? ' · 未收藏' : ' · 已收藏');
  return draft.changed ? '草稿未收藏' : '本次草稿';
}

// 出发到广场时随身带着草稿。更换存档或重新开始即失效，只有主动收藏才会进入存档。
export function installMusicDesk(game) {
  let draft, opened;
  const ui = game.ui;
  const forget = () => { draft = null; opened?.close(true); };
  bus.on('reset', forget);
  bus.on('stateReplaced', forget);
  return function open(page = 'score') {
    if (opened && !opened.veil._closed) return opened;
    if (visitLocked() || game.town.decor.active) return ui.toast('回到自己的小镇再开演吧。');
    if (!draft || draft.source !== S) draft = draftFor(S);
    opened = openDesk(game, draft, open, pages[page] ? page : 'score');
    return opened;
  };
}

function openDesk(game, draft, reopen, initial) {
  const ui = game.ui, source = S, player = createBandPlayer();
  const controls = h('nav', { class:'band-nav', 'aria-label':'音乐台' });
  const tip = h('span', { class:'band-tip', role:'status', 'data-band-draft':'' });
  function showDraft() {
    const state = draftStatus(draft);
    const value = (audio.musicVol ? '' : '静音 · ') + state;
    if (tip.textContent !== value) tip.textContent = value;
    tip.dataset.bandDraft = draft.changed ? 'changed' : draft.slot !== null ? 'saved' : 'preview';
  }
  const area = h('div', { class:'band-page' });
  const body = h('div', { class:'band-desk', 'data-band-desk':'', onkeydown:navigateButtonGrid },
    h('header', { class:'band-heading' }, h('strong', {}, '♫ 花愿音乐台'), tip, controls), area);
  let panel, cleanup, screen;
  const current = () => source === S && !visitLocked() && !game.town.decor.active && !!panel && !panel.veil._closed;
  function draw(page, action, focus = false) {
    cleanup?.();
    player.stop();
    screen = page;
    showDraft();
    body.dataset.bandDesk = page;
    const items = Object.entries(pages).map(([key, title]) =>
      h('button', { 'data-band-tab':key, 'aria-pressed':String(page === key), onclick:e => {
        if (!current() || !body.contains(e.currentTarget)) return;
        draw(key, '', true);
      } }, title));
    controls.replaceChildren(...items);
    const holder = h('div', {class:'band-view'});
    area.replaceChildren(holder);
    const active = () => current() && area.contains(holder);
    const render = { score:scoreSheet, echo:echoPage, album:albumPage }[page];
    cleanup = render({ game, draft, player, draw, replace, active, perform, follow, source, holder,
      atStage:atBandstand(game.town), keys:panel.veil, showDraft }, action);
    if (focus) controls.querySelector('[aria-pressed="true"]')?.focus({ preventScroll:true });
  }
  async function replace(score, label, demo, active, slot = null) {
    if (!active()) return;
    if (draft.changed) {
      const ok = await ui.confirm('换一份曲谱？', '这份草稿还没收藏。换曲后，未收藏的改动会丢失。', '换曲', { focusCancel:true });
      if (!ok || !active()) return;
    }
    Object.assign(draft, { score, original:score, label, slot, demo, half:0, row:0, history:[] });
    draw('score', '', true);
  }
  function follow() {
    if (!current()) return;
    panel.close(true);
    ui.withBack(() => reopen('score'), '花愿音乐台', () => ui.journeyPanel('start'));
  }
  function perform() {
    if (!current() || screen !== 'score') return;
    const { town } = game, door = BANDSTAND.door;
    if (!atBandstand(town)) {
      panel.close(true);
      ui._tempGuide = { ...door, radius:1.55, source, track:source.settings.track };
      ui.toast('带上草稿出发。点箭头，到台前再点「花愿音乐台」。');
      return;
    }
    const error = scoreError(draft.score, draft.demo ? 4 : bandVoices(source));
    if (error) return ui.toast(error);
    const name = draft.changed ? '我的即兴曲' : draft.label || songOf(draft.score.theme).title;
    panel.close(true);
    performSong(game, draft.score, name, () => reopen('score'));
  }
  panel = ui.modal(body, { cls:'band-modal', ariaLabel:'花愿音乐台', skipTutorial:true, onClose:() => {
    cleanup?.();
    player.dispose();
  } });
  draw(initial);
  return panel;
}

function atBandstand(town) {
  return town.zone === 'town' && Math.hypot(town.pos.x - BANDSTAND.door.x, town.pos.z - BANDSTAND.door.z) <= 2;
}
