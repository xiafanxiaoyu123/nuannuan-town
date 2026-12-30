import { h } from '../../core/util.js';
import { saveScore } from '../../core/band-actions.js';
import { BAND_VOICES, RESTS, SONGS, arrangeSong, songOf } from '../../shared/band-music.js';
import { postIllustration } from '../components/post-illustration.js';

export function albumPage(ctx, action) {
  const { holder, source, active, draw, draft, replace, game } = ctx;
  const { ui } = game;
  const saving = action === 'save';
  const button = (props, fn, ...children) => h('button', { ...props, onclick:e => {
    if (active() && holder.contains(e.currentTarget)) fn();
  } }, children);
  const songs = SONGS.map(song => button({ class:'band-card', 'data-band-song':song.id },
    () => replace(arrangeSong(song.id, BAND_VOICES.length), song.title, true, active),
    postIllustration(song.art), h('b', {}, song.title), h('span', {}, '全声部 · ♩ ' + song.tempo)));
  const slots = source.live.bandstand.scores.map((score, index) => {
    const label = '作品 ' + (index+1);
    const line = score ? songOf(score.theme).short + ' · ♩ ' + score.tempo : '尚未收藏';
    const submit = async () => {
      if (!saving) return replace(score, label, false, active, index);
      if (score) {
        const ok = await ui.confirm('覆盖' + label + '？', '原曲「' + line + '」会被当前草稿替换。', '确认覆盖', { focusCancel:true });
        if (!ok || !active()) return;
      }
      const error = saveScore(source, index, score, draft.score);
      if (error) return ui.toast(error);
      draft.slot = index;
      draft.original = draft.score;
      draft.label = label;
      draw('score','',true);
      ui.toast('已收藏为' + label + '，下次进镇还能演奏。');
    };
    return button({ class:'band-slot', disabled:!saving && !score, 'data-band-slot':index }, submit,
      score ? miniature(score) : h('span', { class:'band-slot-blank' }, saving ? '+' : '♫'),
      h('b', {}, saving ? (score ? '覆盖' : '存入') + label : label), h('small', {}, line));
  });
  const explanation = saving ? '选一个位置收藏。已有作品会先询问再覆盖。'
    : draft.changed ? '回「编曲」可继续改。离开游戏前记得收藏。'
      : '示范曲可完整试听，再用已开启的乐器改编。';
  const blank = () => replace({ ...draft.score, lanes:BAND_VOICES.map(() => RESTS) },'',false,active);
  holder.append(h('div', { class:'album-intro' }, h('span', {}, explanation),
    saving ? button({ 'data-band-cancel':'' }, () => draw('score','',true), '返回草稿')
      : button({ 'data-band-blank':'' }, blank, '空白新谱')),
  saving ? h('div', { class:'band-to-save' }, miniature(draft.score),
    h('strong', {}, songOf(draft.score.theme).title + ' · ' + draft.score.tempo + ' BPM'))
    : h('div', { class:'band-songs' }, songs),
  h('div', { class:'band-slots' }, slots));
}

function miniature(score) {
  return h('span', { class:'band-mini', 'aria-hidden':'true' }, score.lanes.map((line,i) =>
    h('span', { class:BAND_VOICES[i].hue }, Array.from(line, key => h('i', { class:key === '0' ? '' : 'filled' })))));
}
