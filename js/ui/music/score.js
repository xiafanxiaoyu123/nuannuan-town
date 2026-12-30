import { h } from '../../core/util.js';
import { BAR, DRUMS, RESTS, SONGS, TEMPOS, bandVoices, scoreError, songOf, putNote } from '../../shared/band-music.js';
import { stationProgress } from '../../shared/town-journey.js';
import { makeGrid } from './note-grid.js';

export function scoreSheet(ctx) {
  const { game, source, draft, active, draw, player, perform, atStage, holder, keys, showDraft } = ctx;
  const { count } = stationProgress(source);
  const voices = bandVoices(source);
  const guide = h('p', { class:'score-tip', role:'status' });
  const palette = h('div', { class:'score-keys' });
  const beat = h('b', { class:'score-now num', 'aria-hidden':'true' });
  const press = fn => e => { if (active() && holder.contains(e.currentTarget)) fn(e); };
  const button = (action, title, fn, cls='') => h('button', {
    class:cls, 'data-band-act':action, onclick:press(fn),
  }, title);
  const undo = button('undo', '撤销', () => {
    if (!draft.history.length) return;
    draft.score = draft.history.pop();
    makeKeys();
    refresh();
  });
  const clear = button('clear', '清行', () => {
    const lanes = draft.score.lanes.slice();
    if (lanes[draft.row] === RESTS) return;
    lanes[draft.row] = RESTS;
    edit({ ...draft.score, lanes });
  });
  const bars = [0,1].map(half => button('half' + half, half ? '9—16' : '1—8', () => {
    draft.half = half;
    refresh();
  }, 'score-half num'));
  const tune = button('theme', '', () => {
    const current = SONGS.findIndex(s => s.id === draft.score.theme);
    edit({ ...draft.score, theme:SONGS[(current+1) % SONGS.length].id });
    makeKeys();
  });
  tune.title = '换调并切换舞台主题';
  const tempo = button('tempo', '', () => {
    const pace = TEMPOS[(TEMPOS.indexOf(draft.score.tempo) + 1) % TEMPOS.length];
    edit({ ...draft.score, tempo:pace });
  }, 'num');
  tempo.title = '改变速度';
  const start = button('play', '试听', () => {
    if (player.playing) stop();
    else listen();
  }, 'score-play');
  const save = button('save', '收藏', () => {
    const error = scoreError(draft.score,voices);
    if (error) return game.ui.toast(error);
    draw('album','save',true);
  });
  const arrange = button('arrange', '改编', () => {
    const lanes = draft.score.lanes.map((line,i) => i < voices ? line : RESTS);
    Object.assign(draft,{ score:{...draft.score,lanes}, demo:false, label:'', slot:null, row:0, history:[] });
    draw('score','',true);
    game.ui.toast('已保留点亮的声部，尽情改编吧。');
  });
  const stage = button('stage', atStage ? '登台演出' : '去音乐台', perform, 'score-stage');
  const grid = makeGrid(ctx, edit, selectRow, count);
  const tools = h('div', { class:'band-tools' }, palette, undo, clear, h('div', { class:'score-bars' }, bars));
  holder.append(tools, grid.board, guide, h('div', { class:'band-foot' }, start, tune, tempo, beat, draft.demo ? arrange : save, stage));
  function edit(score, previous = draft.score) {
    if (draft.demo) return;
    if (previous && previous !== score) {
      draft.history.push(previous);
      if (draft.history.length > 48) draft.history.shift();
    }
    draft.score = score;
    refresh();
  }
  function selectRow(row) {
    if (row === draft.row) return;
    draft.row = row;
    makeKeys();
    refresh();
  }
  function choose(value) {
    const drum = draft.row === 3;
    if (draft.demo || value > (drum ? DRUMS.length : 6)) return;
    if (drum) draft.drum = value;
    else draft.pitch = value;
    if (value && !player.playing) player.cue(putNote(draft.score,draft.row,0,value), draft.row, 0);
    markKeys();
  }
  function markKeys() {
    const pitch = draft.row === 3 ? draft.drum : draft.pitch;
    for (const el of palette.children) el.setAttribute('aria-pressed', String(Number(el.dataset.pitch) === pitch));
  }
  function makeKeys() {
    const values = draft.row === 3 ? DRUMS : songOf(draft.score.theme).notes;
    const keys = [...values, '擦除'].map((symbol,i) => {
      const key = (i+1) % (values.length+1);
      return h('button', { 'data-pitch':key, disabled:draft.demo, 'aria-label':key ? '选择音符 ' + symbol : '擦除',
        onclick:press(() => choose(key)) }, symbol);
    });
    palette.replaceChildren(...keys);
    markKeys();
  }
  function refresh() {
    grid.paintBoard();
    const score = draft.score;
    tune.textContent = songOf(score.theme).short;
    tempo.textContent = '♩ ' + score.tempo;
    tune.disabled = draft.demo;
    tempo.disabled = draft.demo || player.playing;
    undo.disabled = !draft.history.length || draft.demo || player.playing;
    clear.disabled = draft.demo || score.lanes[draft.row] === RESTS;
    for (let i=0; i<bars.length; i++) bars[i].setAttribute('aria-pressed', String(draft.half === i));
    showDraft();
    guide.textContent = draft.demo ? '完整示范曲 · 点「改编」带走已点亮的声部。'
      : draft.changed ? '本次进镇可继续编辑。离开游戏前请收藏到乐谱夹。'
        : '选音后点格子，按住横划连填。再点同音擦除。';
  }
  function listen() {
    const error = scoreError(draft.score,draft.demo ? 4 : voices);
    if (error) return game.ui.toast(error);
    const started = player.play(() => draft.score, { progress:sample => {
      grid.playHead(sample.beat);
      const label = (sample.beat+1) + '/16';
      if (beat.textContent !== label) beat.textContent = label;
      const half = Math.floor(sample.beat / BAR);
      for (let i=0; i<bars.length; i++) bars[i].classList.toggle('audible', half === i);
    } });
    if (!started) return;
    start.textContent = '停止';
    refresh();
  }
  function stop() {
    player.stop();
    grid.playHead(-1);
    bars.forEach(b => b.classList.remove('audible'));
    beat.textContent = '';
    start.textContent = '试听';
    refresh();
  }
  function keydown(e) {
    if (!active() || e.defaultPrevented || e.repeat || e.altKey || e.isComposing) return;
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() === 'z') { e.preventDefault(); undo.click(); }
      return;
    }
    if (/^[0-6]$/.test(e.key)) { e.preventDefault(); choose(Number(e.key)); }
    if (e.code === 'KeyP') { e.preventDefault(); start.click(); }
  }
  makeKeys();
  refresh();
  keys.addEventListener('keydown',keydown);
  return () => {
    grid.dispose();
    keys.removeEventListener('keydown',keydown);
  };
}
