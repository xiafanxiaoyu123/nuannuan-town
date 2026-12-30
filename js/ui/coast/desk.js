import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { bus, S, visitLocked } from '../../core/state.js';
import { h } from '../../core/util.js';
import { atCoast } from '../../core/coast-actions.js';
import { coastPages } from '../../shared/coast-sketches.js';
import { COAST_SITES } from '../../shared/coast-sites.js';
import { navigateButtonGrid } from '../components/actions.js';
import { fieldPage } from './field.js';
import { sketchPage } from './sketchpad.js';
import { albumPage, printPage } from './album.js';

export function openCoast(game,site) {
  const { town, ui, coast }=game, source=S;
  if (app.view!==town || ui.modals || game.busy || visitLocked() || !atCoast(town,site)) return;
  const pages=coastPages(site);
  const desk=h('div',{class:'coast-desk','data-coast':site,onkeydown:navigateButtonGrid});
  let panel, screen, raf, elapsed=0, last=0, closing=false;
  const alive=()=>panel && !panel.veil._closed && source===S && app.view===town && !visitLocked();
  const canDraw=()=>alive() && !closing && !app.orientationBlocked && !desk.closest('[inert]');
  const close=()=>panel?.close(true);
  const frame=stamp=>{
    if (!alive()) return close();
    const dt=last ? Math.min(.05,(stamp-last)/1000) : 0;
    last=stamp;
    if (!document.hidden && !app.orientationBlocked && !closing) {
      elapsed+=dt;
      screen?.frame?.(elapsed,dt);
    }
    raf=requestAnimationFrame(frame);
  };
  const exit=async()=>{
    if (closing || !alive()) return;
    closing=true;
    if (!screen?.unfinished?.() || await ui.confirm('收起还没画完的稿子？','已经收藏的画稿会保留，这一张要从头再画。','收起画稿',{focusCancel:true})) close();
    closing=false;
  };
  function action(key,fn,...parts) {
    const button=h('button',{'data-coast-act':key,onclick:()=>{
      if (!canDraw() || !desk.contains(button)) return;
      audio.sfx('tab');
      fn(button);
    }},parts);
    return button;
  }
  function header(title,subtitle,extra) {
    return h('div',{class:'coast-head'},h('strong',{},title,h('span',{},subtitle)),extra,action('exit',exit,'离开'));
  }
  function show(page) {
    const active=desk.contains(document.activeElement);
    screen=page;
    desk.dataset.screen=page.name;
    desk.replaceChildren(...page.nodes);
    page.frame?.(elapsed,0);
    if (active) (page.focus || desk.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
  }
  function field(item) {
    const next=item || pages.find(p=>!source.live.coast.prints[p.id]) || pages[0];
    if (next.site!==site) return;
    show(fieldPage(ctx,next));
  }
  function toOther() {
    const id=site==='tidepool' ? 'winddeck' : 'tidepool';
    const {door,r,name}=COAST_SITES[id];
    close();
    ui._tempGuide={...door,where:name,zone:'town',reach:r*.82,radius:r-.04,manual:true,atId:id,source,track:source.settings.track};
    ui.updateGuide();
    ui.walkToGuide();
  }
  const ctx={game,source,site,pages,action,header,field,toOther,canDraw,
    sketch:study=>show(sketchPage(ctx,study)),
    album:index=>show(albumPage(ctx,index)),
    print:(item,fresh)=>show(printPage(ctx,item,fresh))};
  if (!coast.enter(site)) return ui.toast('请等镜头停稳，再打开手绘册。');
  const off=['reset','stateReplaced','zoneChanged'].map(event=>bus.on(event,close));
  panel=ui.modal(desk,{cls:'coast-modal',veilCls:'coast-veil',ariaLabel:COAST_SITES[site].name+' · 两岸手绘册',
    clear:true,bare:true,keep3d:true,skipTutorial:true,onVeilPress:()=>false,
    onEscape:()=>{exit();return true;},onClose:()=>{
      cancelAnimationFrame(raf);
      for (const stop of off) stop();
      coast.exit();
    }});
  try {
    field();
    raf=requestAnimationFrame(frame);
  } catch (error) { close(); throw error; }
  return panel;
}
