import { audio } from '../../core/audio.js';
import { h } from '../../core/util.js';
import { saveCoastPrint } from '../../core/coast-actions.js';
import { coastSubject } from '../../shared/coast-sketches.js';
import { inkStatus, sketchEdges } from '../../shared/coast-ink.js';

const xy=n=>[50+n%5*100,50+Math.floor(n/5)*100];
const dotName=n=>'第'+(Math.floor(n/5)+1)+'行第'+(n%5+1)+'点';
const line=([a,b])=>'M'+xy(a).join(' ')+'L'+xy(b).join(' ');

export function sketchPage(ctx,study) {
  const {header,action,source,game}=ctx;
  const item=coastSubject(study.id),edges=sketchEdges(item.id),before=source.live.coast;
  const dots=new Map(), trail=study.trail;
  let state=inkStatus(item.id,trail), pointer=null, last, hinted=null;
  const quality=h('strong',{class:'coast-quality'});
  const title=header(item.name,'一笔画',quality);
  const canvas=h('div',{class:'coast-lines','aria-hidden':'true'});
  const board=h('div',{class:'coast-board','data-coast-board':''},canvas);
  const counter=h('h2');
  const note=h('p',{class:'coast-clue',role:'status'});
  const hint=action('guide',()=>{
    hinted=state.good[0];
    study.clean=false;
    update('连到'+dotName(hinted)+'的星标。练习可收藏，回现场重新挑战可得金星。');
  },'提示一笔（练习）');
  const retry=action('retry',async()=>{
    if (trail.length>1 && !await game.ui.confirm('回到现场，重新挑战？',
      '将清空本次练习的画线。已收藏的画稿、墨色和邮戳都会保留。','重新观察',{focusCancel:true})) return;
    if (board.isConnected && ctx.canDraw()) ctx.field(item);
  },'重新挑战');
  const undo=action('undo',()=>{trail.pop(); hinted=null; update('退回一笔，可以改走另一条线。');},'撤回');
  const reset=action('reset',()=>{
    trail.length=1; hinted=null; update();
  },'重画');
  const save=action('save',submit,'再保存一次');
  save.className='is-main';
  const rail=h('aside',{class:'coast-rail coast-tools'},h('h3',{},'两岸手绘册'),counter,note,
    h('div',{class:'coast-row'},undo,reset),h('div',{class:'coast-row'},hint,retry),save);
  for (const n of new Set(item.line)) {
    const [x,y]=xy(n);
    const button=h('button',{class:'coast-dot','data-ink-dot':n,
      style:{left:x/5+'%',top:y/4+'%'},
      onclick:event=>{if (event.detail===0 && board.isConnected) touch(n);}},h('i'));
    dots.set(n,button);
    board.append(button);
  }
  function touch(n) {
    if (state.done || state.at===n || !board.isConnected || !ctx.canDraw()) return;
    if (!state.choices.includes(n)) {
      note.textContent='沿笔尖旁的虚线走，每条线只能描一次。';
      return;
    }
    if (!state.good.includes(n)) {
      note.textContent='这笔会把余下的线隔开。先绕回这里，再向外走。';
      return;
    }
    audio.sfx('pick',trail.length%6);
    trail.push(n);
    hinted=null;
    update();
    if (state.done) submit();
  }
  function submit() {
    const error=saveCoastPrint(source,before,game.town,study);
    if (error) { note.textContent=error; save.hidden=false; return; }
    audio.sfx('success');
    ctx.print(item,true);
  }
  function update(text) {
    state=inkStatus(item.id,trail);
    counter.textContent='落笔 '+(trail.length-1)+' / '+edges.length;
    const intro=study.clean?'用提示后可收藏，本次不评金星。':'重画仍是练习，重新挑战需回现场观察。';
    note.textContent=text || (state.done?'画好了！':'从双圈点沿虚线点按或拖动，每条线只描一次。'+intro);
    undo.disabled=reset.disabled=trail.length<=1;
    reset.textContent=study.clean?'重画':'重练';
    retry.hidden=study.clean || state.done;
    hint.textContent=study.clean?'提示一笔（练习）':'提示一笔';
    hint.disabled=state.done;
    save.hidden=true;
    const done=trail.slice(1).map((b,i)=>line([trail[i],b])).join('');
    canvas.innerHTML=`<svg viewBox="0 0 500 400" preserveAspectRatio="none">
      <path d="${edges.map(line).join('')}" stroke="#6a9792" stroke-width="4" stroke-dasharray="7 10"/>
      <path d="${done}" stroke="#1e7870" stroke-width="9"/></svg>`;
    for (const [n,button] of dots) {
      button.dataset.brush=n===state.at?'here':hinted===n?'hint':state.choices.includes(n)?'near':trail.includes(n)?'drawn':'empty';
      const role=n===state.at?'笔尖，':hinted===n?'提示，':'';
      button.setAttribute('aria-label',role+dotName(n));
      button.setAttribute('aria-current',n===state.at?'step':'false');
    }
    quality.textContent=study.clean?'独立完成可得金星':'提示已用 · 本次练习';
  }
  function point(event) {
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-ink-dot]');
    if (!target || !board.contains(target)) { last=null; return; }
    if (last===target) return;
    last=target;
    touch(Number(target.dataset.inkDot));
  }
  board.onpointerdown=event=>{
    if (pointer!==null || event.button!==0 || !event.isPrimary || !ctx.canDraw()) return;
    pointer=event.pointerId; last=null;
    board.setPointerCapture(pointer);
    point(event);
  };
  board.onpointermove=event=>{if (event.pointerId===pointer) point(event);};
  board.onpointerup=board.onpointercancel=board.onlostpointercapture=event=>{
    if (event.pointerId===pointer) pointer=null;
  };
  update();
  return {name:'sketch',nodes:[title,h('div',{class:'coast-paper'},board),rail],
    focus:dots.get(trail[0]),unfinished:()=>trail.length>1};
}
