import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { h } from '../../core/util.js';
import { fishIco } from '../../core/icons.js';
import { aquariumGoal, aquariumSchool, inspectShoal, WATER_STUDIES } from '../../shared/aquarium.js';
import { svg } from '../components/svg.js';
import { navigateButtonGrid } from '../components/actions.js';
import { action, arrangement, fishName, studyBook, waterName } from './pages.js';
import { reviewFrame } from './print.js';

function studyHint(state) {
  const { task, layout, focus } = state;
  if (!task) return '点鱼跟拍，轻点水面聚鱼。';
  if (task.personal && state.owned.length<task.count) return '先到钓场点亮 '+task.count+' 种鱼，或打开观察册换一页。';
  if (task.personal && layout.fish.length<task.count) return '到「布景」选 '+task.count+' 种亲手钓到的鱼。';
  if (aquariumSchool(layout).length<task.count) return '到「布景」再选一种，或用馆藏示范。';
  if (task.portrait) return focus ? '现在拍下'+fishName(focus)+'的特写。' : '点鱼或右下角的鱼头像，就能跟拍。';
  return task.prompt;
}

export function mountFinder(state) {
  const { view, leave, ui } = state;
  const root = h('div',{class:'aq-stage',role:'region','aria-label':'潮汐水馆',onkeydown:navigateButtonGrid});
  const water = h('div',{class:'aq-viewport'});
  const count = h('b',{class:'aq-note-total'});
  const tool = h('span');
  const name = h('strong');
  const prompt = h('span');
  const mark = h('span',{class:'aq-target'});
  const status = h('b',{class:'aq-progress'});
  const message = h('div',{class:'aq-message',role:'status'});
  const pod = h('div',{class:'aq-pod'});
  const back = action(state,'leave','离开水馆',leave,svg('back'),h('span',{},'离馆'));
  const design = action(state,'arrange','选择水域和鱼种',()=>openPage('arrange'),svg('fish'),tool);
  const book = action(state,'book','翻开观察册',()=>openPage('book'),svg('book'),'观察册',count);
  const head = h('div',{class:'aq-request'},h('div',{},name,prompt),status);
  const top = h('header',{class:'aq-top'},back,design,head,book);
  const gather = action(state,'touch','轻点水面聚鱼',()=>setTool('touch'),svg('drop'),'聚鱼');
  const feed = action(state,'feed','免费投喂',()=>setTool('feed'),svg('bubbles'),'投喂');
  const clean = action(state,'hide','净景欣赏',()=>minimal(true),svg('eye'));
  const undo = action(state,'unhide','显示取景器',()=>minimal(false),svg('eyeOff'));
  const camera = action(state,'shutter','拍一张 · 空格键',capture,svg('camera'));
  const bottom = h('div',{class:'aq-bottom'},h('nav',{'aria-label':'与鱼互动'},gather,feed,clean),camera,pod);
  water.append(mark,message);
  root.append(top,water,bottom,undo);
  ui.root.append(root);

  let page, rect, previewLayout, timer, hidden=false, mode='touch';
  const canUse = () => root.isConnected && state.valid() && app.view===view && !app.suspended && !ui.modals;
  Object.assign(state,{canUse,openPage,closePage,follow,portrait,preview,say});
  function say(text) {
    clearTimeout(timer);
    message.textContent=text;
    timer=setTimeout(()=>{ message.textContent=''; },3100);
  }
  function setTool(next) {
    mode=next;
    gather.setAttribute('aria-pressed',String(mode==='touch'));
    feed.setAttribute('aria-pressed',String(mode==='feed'));
    if (state.focus) focusFish('');
    say(mode==='feed'?'点水面投下鱼食 · 不消耗库存':'轻点水面聚鱼，点鱼头像跟拍');
    water.classList.toggle('feeding',mode==='feed');
  }
  function sync() {
    const b=water.getBoundingClientRect();
    if (b.width<1 || b.height<1 || !root.isConnected || app.view!==view) return;
    rect={left:b.left,top:b.top,width:b.width,height:b.height};
    const layout=previewLayout || state.layout;
    const focus=page || hidden ? '' : state.focus;
    view.sync({rect,habitat:layout.habitat,fish:[...aquariumSchool(layout)],focus:focus || null});
    const target=aquariumGoal(state.task,rect);
    mark.hidden = !target || !!page || hidden;
    if (target) {
      mark.style.left=target.x-rect.left+'px';
      mark.style.top=target.y-rect.top+'px';
      mark.style.width=target.radius*2+'px';
    }
  }
  function preview(layout) {
    previewLayout=layout;
    sync();
  }
  function refresh() {
    const {layout, task, focus, entry}=state;
    tool.replaceChildren(h('small',{},'布景'),waterName(layout.habitat));
    count.textContent=Object.keys(entry.notes).length+'/'+WATER_STUDIES.length;
    name.textContent=task ? task.name : '自由取景';
    prompt.textContent=studyHint(state);
    pod.replaceChildren(h('span',{},focus ? '跟拍 · '+fishName(focus) : layout.fish.length?'我的鱼群':'馆藏示范'),
      ...aquariumSchool(layout).map(id=>{
        const item=action(state,'follow-'+id,'跟拍'+fishName(id),()=>focusFish(focus===id?'':id),h('img',{src:fishIco(id),alt:''}));
        item.setAttribute('aria-pressed',String(focus===id));
        return item;
      }));
    sync();
    measure();
  }
  function focusFish(id) {
    state.focus=id;
    refresh();
  }
  function minimal(hide) {
    hidden=hide;
    root.classList.toggle('aq-clean',hide);
    top.inert=bottom.inert=hide;
    message.textContent='';
    sync();
    (hide ? undo : clean).focus({preventScroll:true});
  }
  function openPage(type, print) {
    page?.remove();
    message.textContent='';
    root.classList.add('aq-reading');
    top.inert=bottom.inert=water.inert=true;
    const build={arrange:arrangement,book:studyBook,print:()=>print}[type];
    page=build(state);
    root.append(page);
    sync();
    const current=type==='book' ? page.querySelector('.aq-recipients button:enabled') || page.querySelector('.aq-study[aria-pressed=true]') : null;
    current?.scrollIntoView({block:'nearest',behavior:'instant'});
    (current || page.querySelector('button'))?.focus({preventScroll:true});
  }
  function closePage() {
    page?.remove();
    page=null;
    previewLayout=null;
    root.classList.remove('aq-reading');
    top.inert=bottom.inert=water.inert=false;
    refresh();
    camera.focus({preventScroll:true});
  }
  function follow(task) {
    const layout=state.layout;
    let fish=layout.fish;
    if (task?.personal && state.owned.length>=task.count && fish.length<task.count) {
      fish=[...new Set([...fish,...state.owned])].slice(0,task.count);
    } else if (task && !task.personal && aquariumSchool(layout).length<task.count) fish=[];
    state.task=task;
    state.layout={habitat:task?.habitat || layout.habitat,fish};
    state.focus='';
    view.clearSignal();
    closePage();
    if (mode!=='touch') setTool('touch');
    if (fish!==layout.fish) say('已临时配好鱼群 · 家中布景不变');
  }
  function portrait(id,habitat) {
    state.task=null;
    state.layout={habitat,fish:[id]};
    state.focus=id;
    view.clearSignal();
    closePage();
  }
  function currentFrame() {
    return {
      layout:state.layout,focus:state.focus,task:state.task,rect,
      sightings:view.sightings().map(f=>({id:f.id,x:f.x,y:f.y,visible:f.visible,feeding:f.feeding,attracted:f.attracted}))
    };
  }
  function measure() {
    if (page || hidden || !rect) return;
    const shot=inspectShoal(currentFrame());
    const ready=!!shot.note || (!state.task && shot.visible.length>0);
    const text=shot.note?'可拍':state.task?shot.seen.length+'/'+state.task.count:'';
    if (status.textContent!==text) status.textContent=text;
    root.classList.toggle('aq-ready',ready);
  }
  function capture() {
    if (!canUse() || page || hidden || !rect) return;
    const frame=currentFrame();
    let image;
    try { image=view.snapshot(); }
    catch { say('没能取到画面，再按一次快门试试。'); return; }
    if (!image?.url?.startsWith('data:image/jpeg;base64,') || !image.width || !image.height) {
      say('没能取到画面，观察册没有变化。'); return;
    }
    audio.sfx('click');
    openPage('print',reviewFrame(state,frame,image));
  }
  function tap(e) {
    if (!canUse() || page) return;
    if (hidden) { minimal(false); return; }
    const {clientX:x,clientY:y}=e;
    if (mode==='feed') { view.feed(x,y); measure(); return; }
    const fish=view.touch(x,y);
    if (fish && !state.task?.spot) focusFish(fish===state.focus?'':fish);
    else if (state.focus) focusFish('');
    else measure();
  }
  function keydown(e) {
    if (!canUse() || e.defaultPrevented || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const escape=()=>hidden ? minimal(false) : page ? closePage() : leave();
    const actions={Escape:escape};
    if (!page && !hidden) {
      actions.KeyF=()=>setTool(mode==='feed'?'touch':'feed');
      actions.KeyH=()=>minimal(true);
      actions.KeyB=()=>openPage('book');
      if (e.target===camera || !root.contains(e.target)) actions.Space=capture;
    }
    const fn=actions[e.code];
    if (!fn) return;
    e.preventDefault(); e.stopPropagation();
    fn();
  }
  function tick() {
    if (app.view!==view || !state.valid()) { leave(); return; }
    measure();
  }
  const observer=new ResizeObserver(sync);
  observer.observe(water);
  function dispose() {
    observer.disconnect();
    const index=app.hooks.indexOf(tick);
    if (index>=0) app.hooks.splice(index,1);
    window.removeEventListener('keydown',keydown,true);
    clearTimeout(timer);
    root.remove();
  }
  try {
    app.hooks.push(tick);
    window.addEventListener('keydown',keydown,true);
    water.addEventListener('click',tap);
    gather.setAttribute('aria-pressed','true');
    feed.setAttribute('aria-pressed','false');
    refresh();
    camera.focus({preventScroll:true});
  } catch (error) {
    dispose();
    throw error;
  }
  return { dispose };
}
