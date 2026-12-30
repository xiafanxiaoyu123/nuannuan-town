// 规则页只用游戏内的图形与文字。翻页不抢答，也不把浏览过的页码当作已读进度。
import { h } from '../../core/util.js';
import { svg } from './svg.js';

const COVERS = {
  controls:['操作','hand'], camera:['镜头','eye'], settings:['设置','gear'], performance:['画面','gear'],
  save:['存档','book'], partitions:['装修','home'], levels:['营业','star'], endless:['营业','star'],
  piano:['演奏','music'], springWreath:['樱花祭','sprout'], summerDrum:['夏日祭','music'],
  harvestBasket:['丰收节','bag'], winterSnowman:['初雪祭','star'],
};

export function lessonPage(body, id, lesson, index, flip, dismiss) {
  const sheet = lesson.pages[index], total = lesson.pages.length;
  const final = index + 1 === total, [topic, art] = COVERS[id] || ['手记', 'book'];
  const book = h('section', {class:'lesson-reading','data-tut-text-explain':id,'aria-live':'polite'},
    h('aside', {class:'lesson-mark'}, svg(art), h('b',{},topic), h('span',{},index + 1 + ' / ' + total)),
    h('div', {class:'lesson-copy'}, h('h3',{},sheet.h), h('p',{},sheet.p)));
  const control = (selector, label, fn, style = 'alt') => h('button', {
    type:'button', class:'btn sm ' + style, [selector]:'', onclick:event => {
      if (event.currentTarget.isConnected && body.contains(event.currentTarget)) fn();
    },
  }, label);
  const previous = control('data-tutorial-prev','上一页',() => flip(-1));
  previous.disabled = index === 0;
  const next = control('data-tutorial-next',final ? '读完了' : '下一页',() => flip(1), 'lesson-next');
  const controls = h('nav', {class:'tut-action-row','aria-label':'阅读选项'},
    control('data-tutorial-later','稍后再看',dismiss), total > 1 && previous, next);
  body.replaceChildren(h('h2',{},lesson.title),book,controls);
  if (body.parentElement) body.parentElement.scrollTop = 0;
}
