// 完成进度与设备提示记录分开：读完才算已读，自动提示每个版本只展示一次。
import { S, save } from '../core/state.js';
import { TUTORIALS } from '../data.js';
import { app } from '../core/app.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { svg } from './components/svg.js';
import { lessonPage } from './components/lesson-page.js';
import { lessonScene } from './components/lesson-scene.js';
import { navigateButtonGrid } from './components/actions.js';
import { storyChapterState } from '../shared/story-galgame.js';
import { arrivalPage } from './components/arrival.js';
import { syncModalRenderThrottle } from './overlays.js';
import {
  PANEL_TUTORIALS,
  TEXT_ONLY_TUTORIALS,
  MENTORS,
  DEFAULT_SHOT_TEMPLATES,
  STORY_DIRECTOR_PRESETS,
} from './tutorial-presets.js';

export const tutorialVersion = id => TUTORIALS[id]?.version || 1;
export const tutorialRead = id => Number(S.tut?.[id] || 0) >= tutorialVersion(id);
export const tutorialAutoSkipReason = id => tutorialRead(id) ? 'read' :
  S.settings.autoTutorials === false ? 'disabled' :
  Number(S.settings.tutorialSeen?.[id] || 0) >= tutorialVersion(id) ? 'seen' : '';
export function tutorialPreferenceControl() {
  const button=h('button',{type:'button',class:'btn alt sm bento-tile','data-auto-tutorials':'',onclick:()=>{
    audio.init();audio.sfx('tab');S.settings.autoTutorials=S.settings.autoTutorials===false;save();render();
  }});
  const render=()=>{const enabled=S.settings.autoTutorials!==false;button.textContent=enabled?'自动引导：开':'自动引导：关';button.setAttribute('aria-pressed',String(enabled));};
  render();
  return h('div',{class:'tutorial-preference bento-row-card'},button,h('p',{class:'fine'},'每条引导只自动展示一次。关闭后仍可在「玩法帮助」中随时查看；不会重置任务或已读进度。'));
}

function resolveDirectorForTutorial(id, residentId) {
  if (TEXT_ONLY_TUTORIALS.has(id)) return { mode:'text_explain', id };
  const preset = STORY_DIRECTOR_PRESETS[id] || {};
  const resident = id === 'req' && MENTORS[residentId];
  const mentor = resident || MENTORS[preset.mentor] || MENTORS.dada;
  const choices = preset.choices || [
    { label:'想再看一次怎么办？', reply:'点头像，打开「玩法帮助」，随时能回来。' },
    { label:'我想先自己试试。', reply:'好，有问题再来找我吧。' },
  ];
  return {
    mode: 'story_camera',
    id,
    mentor, resident,
    arcLink: preset.arcLink || null,
    shots: preset.shots || null,
    stageShots: preset.stageShots || null,
    leads: preset.leads || null,
    choices,
    // 没有专门写选项的引导用的是两句通用回应：只在最后一页出现，免得每一页都是同样两个选项
    genericChoices: !preset.choices,
  };
}

// 镜头写死的是默认布局里的坐标；玩家可以在装修里把田挪走。带 anchor 的镜头按「设计时中心 → 当前实际中心」整体平移
function shotAnchorOffset(town, anchor) {
  if (!anchor?.at) return null;
  const decor = town?.decors?.[anchor.zone || 'home'];
  const ents = decor?.entries instanceof Map ? [...decor.entries.values()] : Object.values(decor?.entries || {});
  const ids = anchor.kind === 'plots' ? ['plot', 'bigplot'] : (anchor.ids || []);
  const pts = ids.length ? ents.filter((r) => ids.includes(r?.e?.id) && r.obj?.position).map((r) => r.obj.position) : [];
  if (!pts.length && anchor.prop && town?.[anchor.prop]?.position) pts.push(town[anchor.prop].position);
  if (!pts.length && anchor.interId) {
    const it = town?.inter?.find((i) => i.id === anchor.interId);
    if (it) pts.push({ x: it.x, z: it.z });
  }
  if (!pts.length) return null;
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  return [(Math.min(...xs) + Math.max(...xs)) / 2 - anchor.at[0], (Math.min(...zs) + Math.max(...zs)) / 2 - anchor.at[1]];
}
function computeShotForPage(town, activeView, director, pageIdx) {
  if (director.resident && activeView === town && town?.zone === 'town') {
    const person = town.npcs?.find(n => n.def.id === director.resident.id)?.ch?.root?.position;
    if (person) {
      const {x,y,z} = person;
      const side = pageIdx === 0 ? -3 : 2;
      return { code:'resident', label:director.resident.name, pos:[x+side,y+4.4,z+6.5], look:[x,y+1,z] };
    }
  }
  const tpl = DEFAULT_SHOT_TEMPLATES[pageIdx % DEFAULT_SHOT_TEMPLATES.length];
  if (activeView && activeView !== town && director.stageShots?.length) {
    const stageShot = director.stageShots[pageIdx] || director.stageShots[director.stageShots.length - 1];
    if (stageShot) {
      return {
        code: stageShot.code || tpl.code,
        label: stageShot.label || tpl.label,
        pos: [...stageShot.pos],
        look: [...stageShot.look],
      };
    }
  }
  const custom = director.shots?.[pageIdx] || director.shots?.[director.shots.length - 1] || null;
  const px = Number(town?.pos?.x) || 0;
  const py = Number(town?.pos?.y) || 0;
  const pz = Number(town?.pos?.z) || 0;
  if (custom && (!custom.zone || custom.zone === town?.zone)) {
    const off = custom.anchor ? shotAnchorOffset(town, custom.anchor) : null;
    const move = (v) => (off ? [v[0] + off[0], v[1], v[2] + off[1]] : [...v]);
    return {
      code: custom.code || tpl.code,
      label: custom.label || tpl.label,
      pos: move(custom.pos),
      look: move(custom.look),
    };
  }
  const fallbackLabel = town?.zone === 'house' ? `${tpl.label.split('·')[0].trim()} · 暖暖小屋室内视角` : town?.zone === 'home' ? `${tpl.label.split('·')[0].trim()} · 后院庭院视角` : tpl.label;
  return {
    code: custom?.code || tpl.code,
    label: fallbackLabel,
    pos: [px + tpl.off[0], Math.max(py + 2.5, py + tpl.off[1]), pz + tpl.off[2]],
    look: [px + tpl.lookOff[0], py + tpl.lookOff[1], pz + tpl.lookOff[2]],
  };
}

function sceneCamera(r, director, activeView, town) {
  const canDriveTownCam=activeView===town&&town?.camera&&(!town.cine||r.id==='photo'&&town.photoOn);
  const canDriveStageCam=!r.panel&&activeView&&activeView!==town&&activeView.camera&&director.stageShots?.length;
  if (!canDriveTownCam && !canDriveStageCam) return null;
  const cineState={px:0,py:0,pz:0,lx:0,ly:0,lz:0,init:false,target:null,moves:0};
  const cineFn=(time,dt,cam)=>{
    const tgt=cineState.target;if(!tgt||!cam)return;
    const swayAmp=canDriveStageCam?0.12:0.42;
    const swayX=Math.sin(time*0.7)*swayAmp,swayZ=Math.cos(time*0.55)*(swayAmp*0.8);
    const tx=tgt.pos[0]+swayX,ty=tgt.pos[1],tz=tgt.pos[2]+swayZ;
    const tlx=tgt.look[0],tly=tgt.look[1],tlz=tgt.look[2];
    if(!cineState.init){
      cineState.px=tx;cineState.py=ty;cineState.pz=tz;
      cineState.lx=tlx;cineState.ly=tly;cineState.lz=tlz;
      cineState.init=true;
    }else{
      const k=Math.min(1,Math.max(0.08,(dt||0.016)*4.2));
      cineState.px+=(tx-cineState.px)*k;cineState.py+=(ty-cineState.py)*k;cineState.pz+=(tz-cineState.pz)*k;
      cineState.lx+=(tlx-cineState.lx)*k;cineState.ly+=(tly-cineState.ly)*k;cineState.lz+=(tlz-cineState.lz)*k;
    }
    cam.position.set(cineState.px,cineState.py,cineState.pz);
    cam.lookAt(cineState.lx,cineState.ly,cineState.lz);
    cineState.moves++;
    r.currentShot={code:tgt.code,label:tgt.label,pos:[cineState.px,cineState.py,cineState.pz],look:[cineState.lx,cineState.ly,cineState.lz],moves:cineState.moves};
  };
  if(canDriveTownCam){
    const prevCine=town.cine;
    const origPos=town.camera.position.clone();
    const origQuat=town.camera.quaternion.clone();
    r._restoreCine=()=>{
      if(town.cine===cineFn)town.cine=prevCine||null;
      town.camera.position.copy(origPos);
      town.camera.quaternion.copy(origQuat);
    };
    town.cine=cineFn;
  }else if(canDriveStageCam){
    const origPos=activeView.camera.position.clone();
    const origQuat=activeView.camera.quaternion.clone();
    const hasOwnUpdate=Object.prototype.hasOwnProperty.call(activeView,'update');
    const prevUpdate=activeView.update;
    activeView.update=function(dt,time){
      prevUpdate?.call(this,dt,time);
      cineFn(time||performance.now()/1000,dt||0.016,this.camera);
    };
    r._restoreCine=()=>{
      if(hasOwnUpdate)activeView.update=prevUpdate;else delete activeView.update;
      activeView.camera.position.copy(origPos);
      activeView.camera.quaternion.copy(origQuat);
    };
  }
  return target => {
    cineState.target = target;
    cineFn(performance.now()/1000, .08, activeView.camera);
  };
}

function lessonLine(director, page) {
  const line = director.leads?.[page];
  if (!line || typeof line === 'string') return line;
  const touch = app.mobile || globalThis.matchMedia?.('(pointer: coarse)')?.matches;
  return touch && line.touch ? line.touch : line.key;
}

function lessonKey(event, tapBlank) {
  if (event.isComposing || event.defaultPrevented || app.orientationBlocked) return;
  if (event.code === 'Space' || event.code === 'Enter') {
    if (event.repeat) { event.preventDefault(); return; }
    if (event.target?.closest?.('button,a,input,select,textarea,[data-tut-full-text]')) return;
    event.preventDefault();
    tapBlank();
    return;
  }
  const row = event.target?.closest?.('.tut-choice-row,.tut-action-row,.tut-pager,.tut-cine-tools');
  if (row) navigateButtonGrid(event,row);
}

export class TutorialManager {
  constructor(ui) { this.ui=ui;this.queue=[];this.active=null;this.timer=null; }
  context(options={}) {
    const view=app.view,zone=view===this.ui.game.town?view.zone:null,source=S;
    return {view,valid:()=>S===source&&app.view===view&&!view?.dead&&(!zone||view.zone===zone)&&
      (!options.panel||(!options.panel.veil._closed&&options.panel.veil.isConnected))&&(!options.valid||options.valid())};
  }
  request(id,force=false,options={}) {
    if(!TUTORIALS[id])return Promise.resolve({completed:true,reason:'read'});
    const ctx=this.context(options),existing=[this.active,...this.queue].find(r=>r&&r.id===id&&r.view===ctx.view&&r.panel===options.panel&&!r.finished&&this.valid(r));
    if(existing)return existing.promise;
    const skip=tutorialAutoSkipReason(id);
    if(!force&&skip)return Promise.resolve({completed:true,reason:skip});
    const pending=force&&!options.onBack&&this.ui?._pendingModalBack;if(pending)delete this.ui._pendingModalBack;
    const r={id,force,...ctx,hold:options.hold,panel:options.panel,resume:options.resume,
      onBack:options.onBack||pending?.onBack,backLabel:options.backLabel||pending?.backLabel,finished:false};
    r.promise=new Promise(resolve=>r.resolve=resolve);this.queue.push(r);this.pump();return r.promise;
  }
  attachPanel(panel,content) {
    const activity=content?.matches?.('.festival-workshop')?content:content?.querySelector?.('.festival-workshop');
    const id=activity?({sakura:'springWreath',summer:'summerDrum',harvest:'harvestBasket',snow:'winterSnowman'}[activity.dataset.festival]):PANEL_TUTORIALS.find(([selector])=>content?.matches?.(selector)||content?.querySelector?.(selector))?.[1];
    if(id)this.request(id,false,{panel});
  }
  valid(r) { try{return !!r.valid();}catch{return false;} }
  schedule() { if(!this.timer&&(this.active||this.queue.length))this.timer=setTimeout(()=>{this.timer=null;this.pump();},50); }
  pump() {
    for(const r of [...this.queue])if(!this.valid(r))this.finish(r,false,'context');
    if(this.active&&!this.valid(this.active))this.finish(this.active,false,'context');
    if(this.active){this.schedule();return;}
    const veils=[...this.ui.root.querySelectorAll(':scope > .veil')].filter(e=>!e._closed),top=veils.at(-1);
    const r=this.queue.find(r=>r.panel?top===r.panel.veil:!this.ui.modals&&!r.hold?.());
    if(r&&!this.ui.irisEl?.classList.contains('closed')){
      this.queue.splice(this.queue.indexOf(r),1);
      const skip=tutorialAutoSkipReason(r.id);
      if(!r.force&&skip){this.finish(r,true,skip);return;}
      this.active=r;this.show(r);
    }
    this.schedule();
  }
  storyButton(r, link, title, active, readingPosition) {
    const { town } = this.ui.game;
    if (!link || !this.ui.storyScene || r.panel || r.view !== town || town?.decor?.active || town?.photoOn) return null;
    const unlocked = () => storyChapterState(link.arcId,link.chIdx,S)?.unlocked;
    if (!unlocked()) return null;
    return h('button', {
      type:'button', class:'tut-tool','data-tut-open-story':link.arcId + ':' + link.chIdx,
      onclick:() => {
        if (!active() || !unlocked()) return;
        audio.sfx('click');
        const resume = readingPosition();
        // 由剧场结束时的 completeStoryChapter 标记已读，打开、取消都不算完成。
        this.finish(r,false,'story');
        const back = this.ui._closingModalBack;
        this.ui._closingModalBack = null;
        this.ui.storyScene(link.arcId,link.chIdx,{
          fromTutorialId:r.id, backLabel:title,
          onDone:() => {
            if (this.valid(r)) this.request(r.id,true,{
              resume, onBack:back?.onBack || r.onBack, backLabel:back?.backLabel || r.backLabel,
            });
          },
        });
      },
    },svg('clapper'),'看故事');
  }
  show(r) {
    const lesson = TUTORIALS[r.id], total = lesson.pages.length;
    const director = resolveDirectorForTutorial(r.id, r.panel?.content?.dataset?.reqPanel);
    const story = director.mode === 'story_camera', town = this.ui.game.town;
    const camera = story && sceneCamera(r,director,r.view,town);
    const active = () => this.active === r && !r.finished && this.valid(r);
    const body = h('div',{class:story ? 'tutbody' : 'lesson-pages'});
    // 退出演出仍回到原路线或阅读页。书签只跟随这次返回，不写入已读历史。
    const welcome = r.id === 'welcome' && (!r.force || r.resume?.welcome);
    let { page = 0, picked = null, answered = false, details = false,
      brief = story && !r.force && total > 1 } = r.resume || {};
    const readingPosition = () => ({ welcome, page, picked, answered, details, brief });
    const dismiss = () => {
      if (!active()) return;
      audio.sfx('click');
      this.finish(r,false,'dismissed');
    };
    const storyBtn = story && this.storyButton(r,director.arcLink,lesson.title,active,readingPosition);
    const skipBtn = story && h('button',{type:'button',class:'tut-tool','data-tut-skip':'',onclick:dismiss},'跳过');
    const skipAllBtn = story && welcome && h('button',{
      type:'button', class:'tut-tool','data-tut-skip-all':'',onclick:() => {
        if (!active()) return;
        S.settings.autoTutorials = false;
        save();
        dismiss();
      },
    },'关闭全部引导');
    const routeBtn = skipAllBtn && S.quest === 0 && r.view === town && h('button',{
      type:'button',class:'tut-tool','data-tut-routes':'',onclick:() => {
        if (!active() || brief) return;
        audio.sfx('tab');
        page = 0;
        picked = null;
        details = false;
        brief = true;
        render();
        focus('[data-arrival]');
      },
    },'选路线');
    const focus = selector => body.querySelector(selector)?.focus({preventScroll:true});
    const turn = amount => {
      if (!active() || (amount < 0 && !page)) return;
      audio.sfx('tab');
      if (page + amount >= total) return this.finish(r,true,'complete');
      page += amount;
      brief = false;
      if (picked) answered = true;
      picked = null;
      render();
      focus(amount < 0 && page ? '[data-tutorial-prev]' : '[data-tutorial-next]');
    };
    const tapBlank = () => {
      if (details) return true;
      if (brief) dismiss();
      else turn(1);
      return true;
    };
    const actions = {
      turn,
      details:() => {
        if (!active()) return;
        details = !details;
        audio.sfx('tab');
        render();
        focus('[data-tut-details]');
      },
      pick:index => {
        if (!active() || picked || answered || !director.choices[index]) return;
        picked = director.choices[index];
        audio.sfx('pick');
        render();
        focus('[data-tutorial-next]');
      },
    };
    const render = () => {
      if (!story) return lessonPage(body,r.id,lesson,page,turn,dismiss);
      const shot = computeShotForPage(town,r.view,director,page);
      camera?.(shot);
      r.guide.dataset.activeSide = picked ? 'right' : 'left';
      r.guide.dataset.camShot = shot.code;
      r.guide.dataset.camLabel = shot.label;
      if (routeBtn && brief) {
        body.replaceChildren(arrivalPage({
          storyBtn, skipBtn, skipAllBtn, showMore:() => { if (brief) turn(1); },
          depart:select => {
            if (!active() || !select()) return false;
            this.finish(r,false,'route');
            return true;
          },
        }));
        return;
      }
      const offer = !answered && (!director.genericChoices || page === total-1);
      lessonScene(body,{
        title:lesson.title, sheet:lesson.pages[page], page, total, brief, details,
        mentor:director.mentor, picked, lead:lessonLine(director,page), shot,
        portrait:this.ui.galPortrait?.bind(this.ui), choices:offer ? director.choices : null,
        storyBtn, skipAllBtn, skipBtn, routeBtn,
      },actions);
    };
    r.guide = h('div',{
      class:'tut tutorial-guide ' + (story ? 'tut-mode-story' : 'tut-mode-text'),
      'data-tutorial':r.id, 'data-tutorial-mode':director.mode, 'aria-label':lesson.title,
      tabIndex:-1, onkeydown:event => lessonKey(event,tapBlank),
    },body);
    render();
    this.openLesson(r,story,lesson.title,tapBlank);
    S.settings.tutorialSeen ??= {};
    S.settings.tutorialSeen[r.id] = tutorialVersion(r.id);
    save();
    if (brief) r.guide.focus({preventScroll:true});
    else focus('[data-tutorial-next]');
  }
  openLesson(r, story, title, tapBlank) {
    // 只接收空白处推进。阅读正文时触屏拖动或点按不会提前关闭。
    r.guide.addEventListener('click',event => {
      if (!event.target?.closest?.('button,a,input,select,textarea,.tut-cine-card,.lesson-reading')) tapBlank();
    });
    const onTutKey = event => {
      if (r.finished || (event.code !== 'Space' && event.code !== 'Enter')) return;
      if (event.target?.closest?.('button,a,input,select,textarea,[data-tutorial]')) return;
      lessonKey(event,tapBlank);
    };
    window.addEventListener('keydown',onTutKey);
    r._offTutKey = () => window.removeEventListener('keydown',onTutKey);
    const press = story ? tapBlank : undefined;
    if (r.panel) {
      if (story) { r._prevPress = r.panel.veilPress; r.panel.veilPress = press; }
      r._prevFocus = r.panel.box?.contains(document.activeElement) ? document.activeElement : null;
      r.content = r.panel.content;
      r.display = r.content.style.display;
      r.content.style.display = 'none';
      r.panel.box.append(r.guide);
    } else {
      r.modal = this.ui.modal(r.guide,{
        ariaLabel:title, tutorial:true, onBack:r.onBack, backLabel:r.backLabel, onVeilPress:press,
        onClose:() => this.finish(r,false,'dismissed'),
      });
    }
    if (!story) return;
    r._cineVeil = (r.modal || r.panel).veil;
    r._cineVeil.classList.add('tut-cine-veil');
    syncModalRenderThrottle(this.ui.root,this.ui.game);
  }
  finish(r,completed,reason) {
    if(!r||r.finished)return;r.finished=true;
    if(r._offTutKey){r._offTutKey();r._offTutKey=null;}
    if (r.panel && r._cineVeil) r.panel.veilPress = r._prevPress;
    if(r._restoreCine){try{r._restoreCine();}catch{}r._restoreCine=null;}
    if(r._cineVeil){r._cineVeil.classList.remove('tut-cine-veil');r._cineVeil=null;syncModalRenderThrottle(this.ui?.root,this.ui?.game);}
    completed=completed&&this.valid(r);
    if(completed&&reason==='complete'){S.tut[r.id]=tutorialVersion(r.id);save();}
    this.queue=this.queue.filter(x=>x!==r);if(this.active===r)this.active=null;
    if(r.content)r.content.style.display=r.display;r.guide?.remove();r.modal?.close(true);
    if(r.panel&&reason!=='closed'){const ft=(r._prevFocus?.isConnected&&!r._prevFocus.disabled&&r._prevFocus)||r.panel.box?.querySelector('button:not([disabled]),[tabindex]:not([tabindex="-1"])');ft?.focus?.({preventScroll:true});}
    r._prevFocus=null;
    r.resolve({completed,reason});
    clearTimeout(this.timer);this.timer=null;
    if(this.active||this.queue.length)this.schedule();
  }
  panelClosed(panel) { for(const r of [this.active,...this.queue])if(r?.panel===panel)this.finish(r,false,'closed');this.schedule(); }
  beforeModal() { if(this.active&&!this.active.panel)this.finish(this.active,false,'interrupted'); }
  cancelAll(reason='context') { for(const r of [this.active,...this.queue])this.finish(r,false,reason);clearTimeout(this.timer);this.timer=null; }
  cancelView(view) { for(const r of [this.active,...this.queue])if(r?.view===view)this.finish(r,false,'context'); }
}
