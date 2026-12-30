import { h } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { coastMatch, coastSubject, seaBreeze, TIDES, HEADINGS, SAILS } from '../../shared/coast-sketches.js';
import { COAST_SITES } from '../../shared/coast-sites.js';

export function fieldPage(ctx,item) {
  const {game,action,source,header,pages,site}=ctx;
  const west=site==='tidepool', day=source.gday, position=pages.indexOf(item);
  const pose={angle:0,trim:1,level:1};
  const matches=()=>coastMatch(item,day,pose);
  let flash='', until=0, elapsed=0, selected=false, hinted=false;
  const title=header(COAST_SITES[site].name,'观察 '+(position+1)+' / '+pages.length,
    action('album',()=>ctx.album(site),'手绘册 '+Object.keys(source.live.coast.prints).length+'/12'));
  const message=h('p',{class:'coast-message',role:'status'});
  const hint=action('hint',()=>{hinted=true; refresh();},'看提示');
  const caption=h('div',{class:'coast-caption'},message,hint);
  const start=action('trace',()=>ctx.sketch({id:item.id,day,pose,trail:[item.line[0]],clean:true}),'开始画画');
  start.className='is-main';
  const rail=h('aside',{class:'coast-rail'});
  const spots=new Map();
  const controls=west ? tidePanel(ctx,pose,refresh) : windPanel(ctx,pose,refresh,item,day);
  const search=h('div',{class:'coast-search'},h('h3',{},west?'潮池寻踪':'听风寻鸟'),h('p',{class:'coast-clue'},item.clue));
  const focus=action('focus',()=>observe(item.id),'对焦海鸟');
  focus.className='is-main';
  const nav=h('div',{class:'coast-row coast-turn'},[-1,1].map(n=>action(n<0?'prev':'next',
    ()=>ctx.field(pages[(position+n+pages.length)%pages.length]),n<0?'‹ 上一页':'下一页 ›')));
  const meet=h('div',{class:'coast-search'},h('h3',{},'找到了'),h('h2',{},item.name),h('p',{class:'coast-clue'},item.caption));
  rail.append(search,controls.element);
  if (!west) rail.append(focus);
  rail.append(nav);
  for (const subject of west ? pages : [item]) {
    const mark=action('spot-'+subject.id,()=>observe(subject.id),h('i'));
    mark.className='coast-spot';
    mark.setAttribute('aria-label','观察'+subject.name);
    mark.hidden=true;
    spots.set(subject.id,mark);
  }
  function observe(id) {
    if (selected || (west ? coastSubject(id)?.level!==pose.level : !matches())) return;
    flash=id; until=elapsed+1.5;
    if (id!==item.id) {
      message.textContent='这是'+coastSubject(id).name+'。'+(matches()?'再看另一边。':'试试别的水位。');
      audio.sfx('water');
      return;
    }
    selected=true;
    audio.sfx('success');
    message.textContent='观察完成。沿虚线一笔画完，就能收藏。';
    hint.hidden=true;
    rail.replaceChildren(meet,start,nav);
    start.focus({preventScroll:true});
  }
  function refresh() {
    if (selected) return;
    controls.sync();
    focus.disabled=!matches();
    if (west) {
      message.textContent=hinted ? '调到'+TIDES[item.level]+'，寻找亮起的圆圈。' : '切换水位，点一处圆圈看看。';
      return;
    }
    const wind=seaBreeze(item,day);
    message.textContent=matches() ? '海鸟靠近了，轻点它或点「对焦海鸟」。'
      : hinted ? '帆头向'+HEADINGS[wind.angle]+'，升到'+SAILS[item.trim]+'。'
      : '看风标转动帆头，再调整帆面。';
  }
  function frame(time,dt) {
    elapsed=time;
    game.coast.frame({time,dt,...pose,match:matches(),active:item.id,flash:time<until?flash:''});
    for (const spot of game.coast.spots()) {
      const button=spots.get(spot.id);
      if (!button) continue;
      button.hidden=selected || !spot.visible || (!west && !matches());
      if (button.hidden) continue;
      button.classList.toggle('is-lit',hinted && spot.id===item.id);
      button.style.transform='translate3d('+Math.round(spot.x)+'px,'+Math.round(spot.y)+'px,0) translate(-50%,-50%)';
    }
  }
  refresh();
  return {name:'field',nodes:[title,...spots.values(),caption,rail],frame,focus:controls.first};
}

function tidePanel({action},pose,refresh) {
  const buttons=TIDES.map((name,i)=>action('tide-'+i,()=>{pose.level=i;refresh();audio.sfx('water');},
    h('i',{style:{'--level':(i+1)*24+'%'}}),name));
  const element=h('div',{class:'coast-tides'},buttons);
  return {element,first:buttons[0],sync(){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(pose.level===i)));
  }};
}

function windPanel({action},pose,refresh,item,day) {
  const wind=seaBreeze(item,day);
  const hint=h('p',{class:'coast-breeze'},'风标 '+HEADINGS[wind.wind]+' · '+wind.shift+' · '+SAILS[wind.trim]);
  const facing=h('b',{class:'coast-facing','aria-live':'polite'});
  const needle=h('i',{class:'coast-needle'});
  const compass=h('div',{class:'coast-compass'},needle,facing);
  const turn=n=>action(n<0?'left':'right',()=>{pose.angle=(pose.angle+8+n)%8; refresh();},n<0?'左转':'右转');
  const left=turn(-1);
  const buttons=SAILS.map((name,i)=>action('sail-'+i,()=>{pose.trim=i;refresh();},name));
  const element=h('div',{class:'coast-wind'},hint,h('div',{class:'coast-row'},left,compass,turn(1)),
    h('div',{class:'coast-row'},buttons));
  return {element,first:left,sync(){
    facing.textContent=HEADINGS[pose.angle];
    needle.style.transform='rotate('+(pose.angle*45)+'deg)';
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(pose.trim===i)));
  }};
}
