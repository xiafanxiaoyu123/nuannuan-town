import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { app } from '../core/app.js';
import { S, bus, visitLocked } from '../core/state.js';
import { shroomCourse, jumpAlbum } from './components/shroom-course.js';

// 按玩家真正看到的画面推进。失焦、旋转和渲染停顿期间不跳过松手窗口。
const FLIGHT_MS = 1150;
const frameStep = elapsed => Math.max(0, Math.min(50,elapsed));

export function openShroomCourse(ctx, jump) {
  const { ui, town, attachFunRowKeys, gameDayNo, flushSave, SHROOM_ROUTES, SHROOM_SEASON_NAMES,
    shroomSeasonOf, shroomRoutesFor, shroomJudge, shroomBook } = ctx;
  if (visitLocked() || town.decor?.active) return;
  const source = S, day = gameDayNo(), season = shroomSeasonOf(day);
  const routes = shroomRoutesFor(day), book = shroomBook(source);
  let route = routes[0], course, modal, frame=0, elapsed=0, previous, pointer, blockClick=false;
  const current = () => source === S && !visitLocked() && !town.decor?.active && body.isConnected && !modal?.veil?._closed;
  const paused = () => document.hidden || app.suspended || app.orientationBlocked;
  const count = h('button',{class:'jump-count','aria-pressed':'false',onclick:()=>{
    if (!current() || frame) return;
    if (count.getAttribute('aria-pressed')==='true') return choose();
    view.replaceChildren(jumpAlbum(SHROOM_ROUTES,SHROOM_SEASON_NAMES,book.cards));
    status.replaceChildren(h('b',{},'四季跳跳卡'),h('span',{},'每条路线成功一次就能收集一张。'));
    action.hidden=true;
    count.setAttribute('aria-pressed','true');
    count.textContent='回到跳台';
  }});
  const view = h('div',{class:'jump-course'});
  const status = h('div',{class:'jump-instruction',role:'status'});
  const choices = routes.map(r => h('button',{ 'data-shroom-route':r.id, onclick:() => {
    if (!current() || frame) return;
    route = r;
    audio.sfx('tab');
    choose();
  } },r.name));
  const action = h('button',{class:'jump-act', 'data-shroom-action':'start',
    onpointerdown:beginHold, onpointerup:endHold, onpointercancel:cancelHold,
    onclick:e=>{
      if (blockClick && e.detail) { blockClick=false; return; }
      if (frame) release();
      else start();
    },
  });
  const body = attachFunRowKeys(h('div', {class:'fun-shroom'},
    h('header',{},h('strong',{},'弹弹蘑菇'),h('b',{},SHROOM_SEASON_NAMES[season]+'季'), count),
    h('div',{class:'fun-pet-row'},choices),view,h('footer',{},status,action)));
  function choose() {
    count.setAttribute('aria-pressed','false');
    action.hidden=false;
    course = shroomCourse(season,route);
    view.replaceChildren(course.body, course.bar);
    choices.forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(route===routes[i]));
      button.classList.toggle('collected', book.cards.includes(routes[i].id));
    });
    showResult();
  }
  function showResult(result) {
    count.textContent = '跳跳卡 '+book.cards.length+'/'+SHROOM_ROUTES.length+' ›';
    count.disabled=false;
    action.textContent = result ? '再跳一次' : '起跳';
    action.dataset.shroomAction = 'start';
    choices.forEach(b=>{ b.disabled=false; });
    if (!result) {
      status.replaceChildren(h('b',{},'目标 · '+route.landing),h('span',{},'按住起跳，落入绿区时松手。也可以点两次。'));
      return;
    }
    const direction = elapsed / FLIGHT_MS < route.window[0] ? '再晚一点松手' : '再早一点松手';
    status.replaceChildren(h('b',{class:'fun-shroom-result'+(result.ok?' on':'')},result.text),
      h('span',{},result.hint || (result.ok?'已收进跳跳卡 · 成功 '+book.best+' 次':direction)));
  }
  function beginHold(e) {
    if (!e.isPrimary || e.button!==0 || !current() || paused()) return;
    blockClick=true;
    if (frame) { release(); return; }
    pointer=e.pointerId;
    action.setPointerCapture?.(pointer);
    start();
  }
  function endHold(e) {
    if (pointer !== e.pointerId) return;
    pointer=null;
    if (frame && elapsed>=175) release();
  }
  function cancelHold(e) {
    if (pointer === e.pointerId) pointer=null;
  }
  function start() {
    if (!current() || paused() || frame) return;
    audio.init();
    audio.sfx('click');
    elapsed=0; previous=undefined;
    count.disabled=true;
    choices.forEach(b=>{ b.disabled=true; });
    course.move(0);
    action.textContent='松手！';
    action.dataset.shroomAction='release';
    status.replaceChildren(h('b',{},route.landing),h('span',{},route.tip));
    frame=requestAnimationFrame(tick);
  }
  function tick(now) {
    if (!current()) return stop();
    if (paused()) previous=undefined;
    else {
      elapsed+=frameStep(now-(previous??now));
      previous=now;
      if (elapsed>=FLIGHT_MS) return release();
      course.move(elapsed/FLIGHT_MS);
    }
    frame=requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(frame);
    pointer=null; frame=0; previous=undefined;
  }
  function release() {
    if (!frame || !current() || paused()) return;
    stop();
    const result = shroomJudge(route,elapsed/FLIGHT_MS);
    course.move(result.timing,true);
    const before = { ...book };
    book.tries++;
    if (result.ok) {
      book.best++;
      if (!book.cards.includes(route.id)) book.cards = [...book.cards,route.id];
      book.bestTiming=Math.max(result.timing,book.bestTiming);
    }
    if (!flushSave()) {
      Object.assign(book,before);
      showResult({text:'这次没有写入存档',hint:'跳跳卡未变，请检查存储空间后再试。'});
      return;
    }
    choices[routes.indexOf(route)].classList.toggle('collected',book.cards.includes(route.id));
    showResult(result);
    audio.sfx(result.ok?'success':'tab');
    jump();
  }
  choose();
  const reset = () => modal?.close(true);
  const off = ['stateReplaced','reset','zoneChanged'].map(name=>bus.on(name, reset));
  modal = ui.modal(body,{cls:'jump-modal',ariaLabel:'弹弹蘑菇',skipTutorial:true,onClose:()=>{
    stop();
    off.forEach(unsubscribe=>unsubscribe());
  }});
  if (modal.content !== body) off.forEach(unsubscribe=>unsubscribe());
  return modal;
}
