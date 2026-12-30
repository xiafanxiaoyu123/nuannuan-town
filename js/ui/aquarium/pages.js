import { h } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { fishIco } from '../../core/icons.js';
import { saveAquariumLayout } from '../../core/aquarium-actions.js';
import { FISH } from '../../shared/fish-catalog.js';
import { AQUARIUM_WATERS, WATER_STUDIES, nextStudy } from '../../shared/aquarium.js';
import { svg } from '../components/svg.js';
import { navigateButtonGrid } from '../components/actions.js';
import { keeperPanel, residentLetters } from './postcards.js';

export const fishName = id => FISH.find(f=>f.id===id)?.name || '';
export const waterName = id => AQUARIUM_WATERS.find(w=>w.id===id)?.name || '';

export function action(state, key, label, run, ...children) {
  return h('button',{
    'data-aq-action':key,'aria-label':label,title:label,
    onclick:event=>{
      if (!event.currentTarget.isConnected || !state.canUse()) return;
      audio.init();
      audio.sfx('tab');
      run(event.currentTarget);
    }
  }, ...children);
}

function drawer(state, title, icon) {
  const close = action(state,'dismiss','收起',()=>state.closePage(),svg('close'));
  const body = h('div',{class:'aq-scroller'});
  const foot = h('div',{class:'aq-footer'});
  const page = h('aside',{class:'aq-drawer',onkeydown:navigateButtonGrid,'aria-label':title},
    h('header',{},svg(icon),h('h2',{},title),close),body,foot);
  return {page,body,foot};
}

function speciesCard(state, fish, active, toggle) {
  const caught = state.owned.includes(fish.id);
  const label = caught ? fish.name : fish.name+' · 去钓场点亮';
  const details = state.entry.portraits[fish.id] ? '已拍特写' : caught ? '可跟拍' : '尚未钓到';
  const item = action(state,'fish-'+fish.id,label,()=>toggle(fish.id),
    h('img',{src:fishIco(fish.id),alt:''}), h('span',{},fish.name,h('small',{},details)),caught ? active && svg('check') : svg('lock'));
  item.setAttribute('aria-pressed',String(active));
  item.disabled=!caught;
  return item;
}

export function arrangement(state) {
  const { page,body,foot } = drawer(state,'我的水景','fish');
  const tabs = h('nav',{class:'aq-waters','aria-label':'选择水域'});
  const text = h('p',{class:'aq-basin-note',role:'status'});
  const grid = h('div',{class:'aq-fish-grid'});
  const original = state.layout;
  let preview = original;
  function showNotice() {
    const names = preview.fish.map(fishName).join('、');
    text.textContent = names ? '同游 '+preview.fish.length+' / 4 · '+names :
      '馆藏示范 · 在钓场点亮图鉴后，可在这里选 1 至 4 种，不消耗鱼获。';
  }
  function render(focus) {
    tabs.replaceChildren(...AQUARIUM_WATERS.map(w=>{
      const button = action(state,'water-'+w.id,w.name,()=>{
        preview={...preview,habitat:w.id};
        render('water-'+w.id);
      },h('i',{class:'aq-water-'+w.id}),w.name);
      button.setAttribute('aria-pressed',String(w.id===preview.habitat));
      return button;
    }));
    const seenFirst = [...FISH].sort((a,b)=>Number(state.owned.includes(b.id))-Number(state.owned.includes(a.id)));
    grid.replaceChildren(...seenFirst.map(f=>speciesCard(state,f,preview.fish.includes(f.id),toggle)));
    showNotice();
    state.preview(preview);
    if (focus) page.querySelector('[data-aq-action="'+focus+'"]')?.focus({preventScroll:true});
  }
  function toggle(id) {
    const fish = preview.fish;
    const add = !fish.includes(id);
    if (fish.length>=4 && add) {
      text.textContent = '已经选满四种，点一下带勾的鱼就能腾出位置。';
      return;
    }
    preview = { ...preview,fish:add ? [...fish,id] : fish.filter(f=>f!==id) };
    render('fish-'+id);
  }
  function save() {
    const error = saveAquariumLayout(state.source,state.entry,preview);
    if (error) { text.textContent=error; return; }
    state.entry = state.source.live.aquarium;
    const task = state.task;
    state.layout = preview;
    state.task = task?.habitat===preview.habitat && !state.entry.notes[task.id] ? task : nextStudy(state.entry,preview,preview.habitat);
    state.focus = '';
    state.closePage();
    state.say(preview.fish.length ? '已存好水景 · 家中大水缸同步展示' : '已切换为馆藏示范');
  }
  body.append(tabs,keeperPanel(state,action),text,grid);
  foot.append(action(state,'guests','用馆藏示范',()=>{
    preview={ habitat:preview.habitat, fish:[] };
    render();
  },'看示范'),action(state,'save','保存水景',save,svg('check'),'保存水景'));
  render();
  return page;
}

function studyButton(state, task, index) {
  const seen = state.entry.notes[task.id];
  const highlight = task.id===state.task?.id;
  const need = task.personal && state.owned.length<task.count;
  const hint = seen ? '初见 · '+seen.map(fishName).join('、') : need ? '还需在钓场点亮 '+(task.count-state.owned.length)+' 种' : task.prompt;
  const button = action(state,'study-'+task.id,task.name,()=>state.follow(task),
    h('b',{},seen ? svg('check') : String(index+1).padStart(2,'0')),
    h('span',{},h('strong',{},task.name),h('small',{},hint)),svg('play'));
  button.className = 'aq-study'+(seen?' taken':'');
  button.setAttribute('aria-pressed',String(highlight));
  return button;
}

export function studyBook(state) {
  const count = Object.keys(state.entry.notes).length;
  const {page,body,foot} = drawer(state,'观察册 '+count+' / '+WATER_STUDIES.length,'book');
  body.append(residentLetters(state,action));
  for (const w of AQUARIUM_WATERS) {
    body.append(h('h3',{class:'aq-section'},h('i',{class:'aq-water-'+w.id}),w.name));
    WATER_STUDIES.forEach((task,index)=>{
      if (task.habitat===w.id) body.append(studyButton(state,task,index));
    });
  }
  const photos = Object.entries(state.entry.portraits);
  body.append(h('h3',{class:'aq-section'},svg('camera'),'鱼类特写 '+photos.length+' / '+FISH.length),
    h('p',{},'选用自己钓过的鱼，点鱼跟拍再按快门。观察册只记鱼种和地点，原片请在拍完后保存。'));
  if (photos.length) body.append(h('div',{class:'aq-portraits'},photos.map(([id,habitat])=>
    action(state,'portrait-'+id,'再看'+fishName(id),()=>state.portrait(id,habitat),
      h('img',{src:fishIco(id),alt:''}),h('span',{},fishName(id),h('small',{},waterName(habitat)))))));
  const next = nextStudy(state.entry,state.layout);
  foot.append(action(state,'free','自由取景',()=>state.follow(null),'自由取景'));
  if (next) foot.append(action(state,'recommend','下一页 · '+next.name,()=>state.follow(next),'下一页',svg('play')));
  return page;
}
