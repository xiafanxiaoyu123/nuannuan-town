// 到达广场才进入演出镜头。现场只读当前作品，切换灯光与独奏不会改谱。
import { bus, S } from '../../core/state.js';
import { h } from '../../core/util.js';
import { createBandPlayer } from '../../core/band-player.js';
import { BAND_VOICES, BEATS, SONGS, songOf, RESTS } from '../../shared/band-music.js';
import { navigateButtonGrid } from '../components/actions.js';

export function performSong(game, score, name, reopen) {
  const source = S, stage = game.bandstand;
  if (!stage.enter()) {
    game.ui.toast('请等镜头停稳再登台。');
    reopen();
    return;
  }
  const player = createBandPlayer();
  let panel, light = SONGS.findIndex(s => s.id === score.theme), tick = -1;
  const parts = new Set(), lamps = Array.from({ length:BEATS }, () => h('i'));
  const current = () => source === S && panel && !panel.veil._closed;
  const close = () => panel?.close(true);
  const back = () => { if (current()) { close(); reopen(); } };
  const off = ['reset','stateReplaced','zoneChanged'].map(event => bus.on(event, close));
  const toggle = h('button', { class:'band-show-play', 'data-band-rest':'', onclick:() => {
    if (!current()) return;
    if (player.playing) { player.stop(); toggle.textContent = '再演一次'; }
    else play();
  } }, '停奏');
  const lighting = h('button', { 'data-band-light':'', onclick:() => {
    if (!current()) return;
    light = (light + 1) % SONGS.length;
    lighting.textContent = '灯光 · ' + SONGS[light].short;
    if (!player.playing) stage.frame({ ...last, theme:SONGS[light].id });
  } }, '灯光 · ' + SONGS[light].short);
  const mix = () => ({ ...score, lanes:score.lanes.map((line,i) => parts.has(i) ? RESTS : line) });
  const switches = BAND_VOICES.map(({ name, hue }, i) => {
    if (score.lanes[i] === RESTS) return null;
    return h('button', { class:'band-channel ' + hue, 'data-band-channel':i, 'aria-pressed':'true',
      title:'开关声部 · ' + name, onclick:e => {
        if (!current()) return;
        if (parts.has(i)) parts.delete(i);
        else parts.add(i);
        e.currentTarget.setAttribute('aria-pressed', String(!parts.has(i)));
      } }, name);
  });
  const marked = h('span', { class:'band-beat-strip', 'aria-hidden':'true' }, lamps);
  const strip = h('div', { class:'band-show', 'data-band-show':'', onkeydown:navigateButtonGrid },
    h('div', { 'data-band-caption':'' }, h('strong', {}, name || songOf(score.theme).title), marked,
      h('span', { class:'num' }, '♩ ' + score.tempo)),
    h('div', { 'data-band-controls':'' }, toggle, switches, lighting,
      h('button', { 'data-band-edit':'', onclick:back }, '回到编曲'),
      h('button', { 'data-band-exit':'', onclick:close }, '谢幕')));
  panel = game.ui.modal(strip, { cls:'band-show-modal', veilCls:'band-show-veil', ariaLabel:'花愿音乐台演奏',
    clear:true, bare:true, keep3d:true, skipTutorial:true, onVeilPress:() => false,
    onClose:() => {
      for (const cleanup of off) cleanup();
      player.dispose();
      stage.exit();
    } });
  let last = { time:0, beat:0, phase:0, hits:[0,0,0,0], theme:score.theme };
  function play() {
    toggle.textContent = '停奏';
    player.play(mix, { progress:sample => {
      const { beat, phase } = sample;
      if (tick !== beat) {
        lamps[tick]?.classList.remove('on');
        lamps[beat].classList.add('on');
        tick = beat;
      }
      const hits = score.lanes.map((line,i) => parts.has(i) || line[beat] === '0' ? 0 : (1 - phase) ** 2);
      last = { ...sample, hits, theme:SONGS[light].id };
      stage.frame(last);
    } });
  }
  play();
  toggle.focus({ preventScroll:true });
  return panel;
}
