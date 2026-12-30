import { h } from '../../core/util.js';
import { finishEcho } from '../../core/band-actions.js';
import { BAR, ECHOES, RESTS, SONGS, arrangeSong, bandVoices, putNote } from '../../shared/band-music.js';

const lessonScore = line => ({ theme:'peach', tempo:72, lanes:[line.padEnd(16,'0'),RESTS,RESTS,RESTS] });

export function echoPage(ctx, selected) {
  const { holder, source, player, active, draw, replace, keys } = ctx;
  const unlocked = source.live.bandstand.echo;
  const index = Number.isInteger(selected) ? selected : Math.min(unlocked,ECHOES.length-1);
  const lesson = ECHOES[index], target = lesson.line;
  const score = lessonScore(target);
  const symbols = SONGS[0].notes;
  const progress = h('span', {class:'echo-total'});
  const status = h('p', {class:'echo-hint',role:'status'});
  const slots = Array.from(target,() => h('b',{}));
  let line = '', hint = false, last = -1, solved = false;
  const button = (attrs, fn, ...children) => h('button', { ...attrs, onclick:e => {
    if (active() && holder.contains(e.currentTarget)) fn();
  } }, children);
  const chapters = ECHOES.map(({ name },i) => button({ 'data-band-lesson':i, disabled:i > unlocked,
    'aria-pressed':String(i === index), 'aria-label':name },
  () => draw('echo',i,true), (i < unlocked ? '✓ ' : '') + (i+1)));
  const notes = symbols.map((note,i) => button({ 'data-echo-key':i+1, style:{ '--n':i } }, () => answer(i+1), note));
  const play = button({ 'data-echo-play':'' }, listen, '听一遍');
  const show = button({ 'data-echo-hint':'', 'aria-pressed':'false' }, () => { hint = !hint; render(); }, '看提示');
  const retry = button({ 'data-echo-retry':'' }, () => { line = ''; solved = false; render(); }, '重来');
  const next = button({ 'data-echo-next':'' }, () => draw('echo',(index+1)%ECHOES.length,true),
    index === ECHOES.length - 1 ? '回到开头' : '下一曲');
  const use = button({ 'data-echo-use':'' }, () => {
    const melody = target.padEnd(BAR,'0');
    const base = arrangeSong('peach',bandVoices(source));
    base.lanes[0] = melody + melody;
    replace(base,lesson.name,false,active);
  }, '拿去编曲');
  const row = h('div', { class:'echo-answers' },slots);
  holder.append(h('div', { class:'echo-title' },h('strong', {},lesson.name), chapters,progress),
    row, status, h('div', { class:'echo-keys' },notes), h('div', { class:'echo-actions' },play,show,retry,use,next));
  function answer(value) {
    if (solved || player.playing) return;
    if (line.length === target.length) line = '';
    line += value;
    player.cue(putNote(score,0,0,value),0,0);
    if (line === target) solved = finishEcho(source,index,line);
    render();
  }
  function listen() {
    if (player.playing) return;
    last = -1;
    line = '';
    solved = false;
    player.play(() => score, { count:target.length, progress:({tick}) => {
      if (tick === last) return;
      last = tick;
      const value = Number(target[tick]);
      notes.forEach((key,i) => key.classList.toggle('sounding', i + 1 === value));
      slots.forEach((slot,i) => {
        slot.classList.toggle('playing', i === tick);
        if (i === tick) slot.textContent = symbols[value-1];
      });
    }, finish:() => { notes.forEach(el => el.classList.remove('sounding')); render(); } });
    render();
  }
  function render() {
    const hearing = player.playing, full = line.length === target.length;
    slots.forEach((slot,i) => {
      const value = line[i] || (!hearing && hint ? target[i] : '');
      slot.textContent = value ? symbols[Number(value)-1] : '·';
      slot.className = !line[i] ? 'blank' : full && target[i] !== line[i] ? 'wrong' : 'played';
    });
    notes.forEach(el => { el.disabled = hearing || solved; });
    for (const el of [play,show,retry]) el.disabled = hearing;
    show.setAttribute('aria-pressed',String(hint));
    show.textContent = hint ? '藏起提示' : '看提示';
    use.hidden = next.hidden = !solved;
    progress.textContent = source.live.bandstand.echo + '/' + ECHOES.length;
    status.textContent = feedback(hearing, full);
    chapters.forEach((el,i) => {
      el.disabled = i > source.live.bandstand.echo;
      el.textContent = (i < source.live.bandstand.echo ? '✓ ' : '') + (i+1);
    });
  }
  function feedback(hearing, full) {
    if (hearing) return '看亮起的琴键，等最后一声结束再弹。';
    if (solved) return source.live.bandstand.echo === ECHOES.length
      ? '六曲全部完成！选一首编成自己的作品吧。'
      : '答对了！可以接着挑战，也可以把旋律写进乐谱。';
    if (!full) return hint ? lesson.tip : '可先点「看提示」。键盘按 1 到 6 对应从左到右。';
    const wrong = [...target].findIndex((value,i) => line[i] !== value);
    if (wrong < 0) return '未能记录本次练习，稍后再试。';
    const correction = hint ? '，这一拍是 ' + symbols[Number(target[wrong])-1] : '';
    return `第 ${wrong+1} 拍先弹错了${correction}。从头再弹，或再听一遍。`;
  }
  function keydown(e) {
    if (!active() || e.defaultPrevented || e.isComposing || e.repeat || e.altKey || e.ctrlKey || e.metaKey || !/^[1-6]$/.test(e.key)) return;
    e.preventDefault();
    answer(Number(e.key));
  }
  keys.addEventListener('keydown',keydown);
  render();
  return () => keys.removeEventListener('keydown',keydown);
}
