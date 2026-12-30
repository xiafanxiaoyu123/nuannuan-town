import { h } from '../core/util.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';

export function playFestivalDrum(pad) {
  if (pad !== 'left' && pad !== 'right') return;
  audio.tone({ f: pad === 'left' ? 165 : 270, instrument: 'drum', dur: .17, vol: .23 });
}

// 旧存档只有鼓面顺序和落槌判定。按均匀的短拍再现鼓序，不把它称作原声录音。
export function drumExcerpt(raw) {
  const take = (Array.isArray(raw) ? raw.slice(0, 12) : []).filter(b => b?.pad === 'left' || b?.pad === 'right');
  if (!take.length) return null;
  const marks = take.map(b => h('span', { class: 'fest-note ' + b.pad }, b.pad === 'left' ? '左' : '右'));
  const label = '听鼓序 · ' + take.length + ' 拍';
  const trigger = h('button', { class: 'btn alt sm', 'data-fest-listen': '', 'aria-pressed': 'false', onclick: () => {
    if (!trigger.isConnected) return;
    if (trigger.getAttribute('aria-pressed') === 'true') return stop();
    audio.init();
    trigger.setAttribute('aria-pressed', 'true');
    trigger.textContent = '停止回听';
    beat(0);
  } }, label);
  const node = h('div', { class: 'fest-score' }, trigger, h('div', { 'aria-label': '鼓序' }, marks));
  let timer;
  function stop() {
    clearTimeout(timer);
    trigger.setAttribute('aria-pressed', 'false');
    trigger.textContent = label;
    marks.forEach(mark => mark.classList.remove('playing'));
  }
  function beat(index) {
    if (index >= take.length || !node.isConnected || !node.getClientRects().length || document.hidden || app.suspended) return stop();
    marks[index - 1]?.classList.remove('playing');
    marks[index].classList.add('playing');
    playFestivalDrum(take[index].pad);
    timer = setTimeout(() => beat(index + 1), 270);
  }
  return { node, stop };
}
