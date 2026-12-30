// 选点只预览。指路创建临时路标，浏览大厅不更换追踪或自动开始营业。
import { h } from '../../core/util.js';
import { bus, S, visitLocked } from '../../core/state.js';
import { app } from '../../core/app.js';
import { gameDate } from '../../core/gametime.js';
import { npcIco } from '../../core/icons.js';
import { ATLAS_PAGES, atlasPoint, atlasTarget } from '../../shared/town-atlas.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { firstShiftEver, SHOPS } from '../../shared/shops.js';
import { completedShifts } from '../../shared/shift-progress.js';
import { postSummary } from '../../shared/town-post.js';
import { stationProgress } from '../../shared/town-journey.js';
import { cornerProgress } from '../../shared/resident-corners.js';
import { coastPages } from '../../shared/coast-sketches.js';
import { planPath } from '../../world/town/pathfind.js';
import { seasonForMonth, SEASONS } from '../../world/seasons.js';
import { click, navigateButtonGrid } from '../components/actions.js';
import { svg } from '../components/svg.js';
import { drawPaper } from './paper.js';
import { atlasLookup } from './lookup.js';

export function openAtlas(game, bakeryOpen, currentPage, destination) {
  const { ui, town } = game, source = S;
  if (!canMark(game)) return ui.toast('回到自己的小镇再看地图吧。');
  const parent = ui._pendingModalBack;
  const entering = ui._tempGuide?.atId;
  let page = ATLAS_PAGES.find(p => p.id === currentPage) || ATLAS_PAGES.find(p => p.stops.some(s=>s.id === entering)) || ATLAS_PAGES[0];
  let selected = destination || entering || 'postOffice';
  const date = gameDate(), season = seasonForMonth(date.month);
  const nav = h('nav', {class:'atlas-nav','aria-label':'导览图分区'});
  const map = h('div',{class:'atlas-map'});
  const detail = h('div',{class:'atlas-detail'});
  const layout = h('div',{class:'atlas-layout'},map,detail);
  let panel, lookup;
  const live = () => !!panel && source === S && !panel.veil._closed && body.isConnected;
  const invoke = fn => click(e => { if (live() && body.contains(e.currentTarget)) fn(e.currentTarget); },'tab');
  const find = h('button', { type:'button', class:'atlas-find', 'data-atlas-find':'', 'aria-expanded':'false',
    onclick:invoke(() => lookup ? backToMap() : openLookup()) }, '找地点');
  const body = h('div',{ class:'atlas', 'data-town-atlas':'', onkeydown:navigateButtonGrid },
    h('div',{class:'atlas-top'},h('strong',{},svg('mapPin'),'小镇地图'),find,nav),layout);
  function backToMap() {
    if (!lookup) return false;
    lookup.replaceWith(layout);
    lookup = null;
    find.textContent = '找地点';
    find.setAttribute('aria-expanded','false');
    find.focus({ preventScroll:true });
    return true;
  }
  function openLookup() {
    lookup = atlasLookup({
      currentPage: page, describe: stop => describe(stop,source,bakeryOpen()), invoke,
      preview(next, id) {
        backToMap();
        selected = id;
        render(next);
        map.querySelector('[aria-pressed="true"]')?.focus({ preventScroll:true });
      },
    });
    find.textContent = '看地图';
    find.setAttribute('aria-expanded','true');
    layout.replaceWith(lookup);
    lookup.querySelector('input').focus({ preventScroll:true });
  }
  const leave = () => panel.close(true);
  function render(next, focus) {
    backToMap();
    page = next;
    body.dataset.townAtlas = page.id;
    const bakeryReady = bakeryOpen();
    const stops = page.stops.map(stop => describe(stop,source,bakeryReady));
    const current = stops.find(s=>s.id === selected) || stops[0];
    nav.replaceChildren(...ATLAS_PAGES.map(tab => h('button',{
      'data-atlas-tab':tab.id, 'aria-pressed':String(tab === page), onclick:invoke(()=>render(tab,true)),
    },tab.name)));
    const art = drawPaper(page,town,season);
    const overlay = h('div',{class:'atlas-route','aria-hidden':'true'});
    const pins = stops.map(stop => h('button',{
      class:'atlas-pin', 'data-atlas-pin':stop.id, 'aria-label':stop.title, title:stop.title,
      style:pinPosition(stop.pin), onclick:invoke(el=>select(stop,el)),
    },h('span',{},stop.person?h('img',{src:npcIco(stop.person),alt:''}):svg(stop.icon)),h('b',{},stop.label)));
    map.replaceChildren(art,overlay,h('i',{class:'atlas-north','aria-hidden':'true'},'N'),...pins);
    function select(stop, focusPin) {
      selected = stop.id;
      pins.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.atlasPin === selected)));
      const target = atlasTarget(town,stop);
      const route = drawRoute(page,town,target,stop.pin,overlay);
      const marker = ui._tempGuide?.atId;
      const status = !target ? '暂不在此处' : town.zone !== 'town' ? '先回到小镇' : route.near ? '已经在附近' : '步行约 ' + route.length + ' m';
      const person = stop.person && ui.residentPanel ? h('button',{ 'data-atlas-person':stop.person, onclick:invoke(()=>{
        leave();
        ui.withBack(()=>openAtlas(game,bakeryOpen,page.id,selected),'小镇地图',()=>ui.residentPanel(stop.person));
      })},'找本人') : null;
      const action = h('button',{class:'atlas-go','data-atlas-go':stop.id, disabled:!target,onclick:invoke(()=>walk(stop))},
        svg(route.near?'check':'mapPin'),route.near?'回到街上':town.zone==='town'?'带我去':'开始指路');
      const cancel = marker===stop.id && h('button',{ class:'atlas-cancel', 'data-atlas-cancel':'', onclick:invoke(()=>{
        ui._tempGuide = null; leave(); ui.toast('已恢复原来的任务指引。');
      })},'取消指路');
      const restoreMap = () => {
        const back = () => openAtlas(game,bakeryOpen,page.id,selected);
        const mapPanel = parent ? ui.withBack(parent.onBack,parent.backLabel,back) : back();
        mapPanel?.content?.querySelector('[data-atlas-lobby]')?.focus({preventScroll:true});
      };
      const lobby = stop.shop && h('button', {
        type:'button', 'data-atlas-lobby':stop.shop, 'aria-label':'进大厅，查看'+stop.title+'的模式',
        onclick:invoke(()=>{
          if (!canMark(game) || (stop.shop==='bakery' && !bakeryOpen())) return;
          leave();
          ui.shopPanel(stop.shop, {onBack:restoreMap, backLabel:'小镇地图'});
        }),
      },'进大厅');
      const aquarium = stop.id==='fish' && h('button',{'data-atlas-aquarium':'',onclick:invoke(()=>{
        const back=()=>openAtlas(game,bakeryOpen,page.id,selected);
        leave();
        ui.aquarium({onBack:()=>parent ? ui.withBack(parent.onBack,parent.backLabel,back) : back()});
      })},'进水馆');
      const heading = SEASONS[season].name+' · '+date.month+'月'+date.day+'日';
      detail.replaceChildren(h('div',{class:'atlas-spine'}, h('span',{},heading), h('b',{},status)),
        h('div',{class:'atlas-story','aria-live':'polite'},h('h2',{},stop.title),
          stop.fact && h('b',{},stop.fact),h('p',{},stop.note)),
        h('div',{class:'atlas-actions' + (aquarium && lobby ? ' atlas-dock' : '')},person||aquarium||'',lobby,cancel||action));
      focusPin?.focus({preventScroll:true});
    }
    select(current);
    if (focus) nav.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  function walk(stop) {
    if (source === S && town === game.town) markTownStop(game, stop, leave);
  }
  render(page);
  const off = ['reset','stateReplaced','zoneChanged'].map(key=>bus.on(key,leave));
  panel = ui.modal(body, {cls:'atlas-modal',ariaLabel:'小镇地图',skipTutorial:true,
    onEscape:backToMap, onClose:()=>off.forEach(unsubscribe=>unsubscribe())});
  if (panel.content !== body) off.forEach(unsubscribe=>unsubscribe());
  return panel;
}

export function markTownStop(game, stop, leave) {
  const { ui, town } = game, source = S;
  const target = atlasTarget(town, stop);
  if (!target || !canMark(game)) return ui.toast('目的地已变化，请重新选一个地方。');
  leave?.();
  if (source !== S || town !== game.town) return;
  const near = town.zone === 'town' && Math.hypot(town.pos.x - target.x, town.pos.z - target.z) < target.radius;
  town.arrivedAt = near ? target.atId : null;
  ui._tempGuide = near ? null : { ...target, source, track: source.settings.track };
  if (near) return ui.toast('已到' + stop.title + '附近，选择右下角的互动。');
  ui.updateGuide();
  if (town.zone === 'town') ui.walkToGuide();
  else ui.toast('跟着路标先回小镇，到门口再确认。');
}

function canMark(game) {
  const t = game.town;
  return app.view === t && !visitLocked() && !t.visitMode && !t.decor.active && !t.photoOn && !t.cine && !game.busy;
}

function describe(stop,state,bakeryOpen) {
  const { id,person } = stop;
  if (id === 'buildSite' && !bakeryOpen) return { ...stop, title:'面包房工地', label:'工地',icon:'hammer',
    fact:'正在筹建', note:'沿着东边的路去看看建材和工期。出资前可先查看缺口。' };
  if (person) {
    const { count,built }=cornerProgress(state,person);
    return { ...stop,fact:'委托 '+count+' 次 · 橱窗 '+built.length+'/2' };
  }
  if (id === 'bandstand') return { ...stop, fact:'花灯 ' + stationProgress(state).count + '/15' };
  if (id==='tidepool' || id==='winddeck') {
    const pages=coastPages(id), count=pages.filter(p=>state.live.coast?.prints[p.id]).length;
    return { ...stop,fact:'本岸画稿 · '+count+'/'+pages.length };
  }
  if (id === 'postOffice') {
    const post=postSummary(state);
    return { ...stop,fact:'已寄 '+post.count+'/'+post.total+(post.ready?' · '+post.ready+' 封待寄':'') };
  }
  const shop = id === 'shop_bistro' ? 'bistro' : id === 'buildSite' ? 'bakery' : id;
  const data = state.shops?.[shop];
  if (SHOPS[shop] && data) {
    const first = firstShiftEver(state,shop,{localPlay:LOCAL_PLAY});
    const fact = first ? '首局到店直接上工' : '店铺 '+data.lv+' 级 · 已营业 '+completedShifts(state, shop)+' 次';
    return { ...stop, shop, fact };
  }
  return stop;
}

const pinPosition = ([x,y]) => ({left:x+'%',top:y+'%'});

function drawRoute(page, town, target, pin, overlay) {
  const inTown = town.zone === 'town';
  overlay.replaceChildren();
  if (!target) return {};
  const [sx,sz] = atlasPoint(page.bounds,target.x,target.z);
  const join = `M${pin[0]} ${pin[1]}L${sx} ${sz}`;
  const mark = h('i',{class:'atlas-target',style:pinPosition([sx,sz])});
  const start = town.pos;
  const near = inTown && Math.hypot(start.x-target.x,start.z-target.z) < target.radius;
  const points = inTown && !near ? planPath(town,start.x,start.z,target.x,target.z,{reach:target.reach+.25}) : [];
  const trail = inTown ? [start,...(points||[]),target] : [];
  let length=0;
  const line = trail.map((p,i)=>{
    if (i) length += Math.hypot(p.x-trail[i-1].x,p.z-trail[i-1].z);
    return atlasPoint(page.bounds,p.x,p.z).join(',');
  }).join(' ');
  const tape=h('span',{html:`<svg viewBox="0 0 100 100" preserveAspectRatio="none">
    <path d="${join}" class="atlas-tie"/>
    ${line ? `<polyline points="${line}" class="atlas-trace"/><polyline points="${line}" class="atlas-dash"/>` : ''}
  </svg>`});
  overlay.append(tape,mark);
  const pos = atlasPoint(page.bounds,start.x,start.z);
  if (inTown && pos.every(n=>n>0 && n<100)) overlay.append(h('span',{class:'atlas-you',style:pinPosition(pos)},'我'));
  return { near,length:Math.ceil(length) };
}
