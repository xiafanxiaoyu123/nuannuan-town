// 潮汐水馆使用小镇同一台渲染器。只接收展示配置，拍照是否记入观察册由玩法层决定。
import { app } from '../core/app.js';
import { THREE } from '../core/kit.js';
import { AQUARIUM_WATERS, aquariumSchool } from '../shared/aquarium.js';
import { FISH } from '../shared/fish-catalog.js';
import { aquariumSwimmers, aquariumSignal, stepAquarium } from '../shared/aquarium-motion.js';
import { createAquariumFish } from '../models/aquarium-fish.js';
import { createAquariumGarden } from '../models/aquarium-garden.js';
import { createAquariumGlimmers } from '../models/aquarium-glimmers.js';
import { createAquariumWater } from '../models/aquarium-water.js';
import { aquariumPhoto } from './aquarium-photo.js';

const fishIds = new Set(FISH.map(f=>f.id));
const habitats = new Set(AQUARIUM_WATERS.map(w=>w.id));
const Z = 12, HALF = 4.5;

function viewportRect(area,width,height) {
  if (!area || !Number.isFinite(area.width) || !Number.isFinite(area.height) || area.width < 2 || area.height < 2) {
    return {left:0,top:0,width,height};
  }
  return { left:area.left || 0, top:area.top || 0, width:area.width, height:area.height };
}

export function createAquariumView(options = {}) {
  const scene = new THREE.Scene();
  const glimmers = createAquariumGlimmers();
  scene.add(glimmers.mesh);
  const camera = new THREE.PerspectiveCamera(2*Math.atan(HALF/Z)*180/Math.PI,1,.2,65);
  camera.position.z = Z; camera.updateMatrixWorld();
  const viewport = {width:app.width || 1280,height:app.height || 800};
  const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const context = { rect:null,signal:null,time:0,count:0,focus:null,quiet:!!quiet?.matches };
  const probe = new THREE.Vector3();
  let habitat = '', fish = [], requested = [], area = null;
  let actors = [], models = [], garden, water;
  let low = false, closed = false;

  function buildSchool(ids) {
    for (const model of models) model.dispose();
    glimmers.reset();
    actors = aquariumSwimmers(ids,low);
    models = actors.map(actor=>createAquariumFish(actor.id,low || actor.companion));
    for (const model of models) scene.add(model.mesh);
    context.count=ids.length;
    context.signal=null;
    fish=ids;
  }

  function sync(next = {}) {
    if (closed) return;
    const economical = app.quality === 'low' || (app.mobile && app.quality !== 'high');
    const change = economical !== low;
    low=economical;
    const selected = habitats.has(next.habitat) ? next.habitat : habitat || 'sunlit';
    if (habitat !== selected || change) {
      water?.dispose(); garden?.dispose();
      glimmers.reset();
      habitat=selected;
      water=createAquariumWater(habitat,low);
      garden=createAquariumGarden(habitat,low);
      scene.add(water.group,garden.mesh);
      context.signal=null;
    }
    if (Array.isArray(next.fish)) requested=[...new Set(next.fish.filter(id=>fishIds.has(id)))].slice(0,4);
    const ids=aquariumSchool({habitat,fish:requested});
    if (change || ids.length !== fish.length || ids.some((id,i)=>fish[i]!==id)) buildSchool(ids);
    if ('focus' in next && next.focus !== context.focus) {
      context.focus=next.focus;
      if (context.focus && !context.signal?.feeding) context.signal=null;
    }
    if (!ids.includes(context.focus)) context.focus=null;
    if ('rect' in next) area=next.rect;
    context.rect=viewportRect(area,viewport.width,viewport.height);
    update(0);
  }

  function onResize(width,height) {
    if (closed || !width || !height) return;
    viewport.width=width; viewport.height=height;
    camera.aspect=width/height; camera.updateProjectionMatrix();
    context.rect=viewportRect(area,width,height);
    if (water) update(0);
  }

  function place(mesh, model, state, rect) {
    const x = rect.left + state.u * rect.width, y = rect.top + state.v * rect.height;
    const scale = (Z-state.z) * (2*HALF) / (Z*viewport.height);
    mesh.position.set((x-viewport.width/2)*scale,(viewport.height/2-y)*scale,state.z);
    const ray = state.id==='moon';
    mesh.rotation.set(ray ? .76*Math.cos(state.yaw) : .039*Math.cos(state.tail),state.yaw,state.pitch,'ZYX');
    mesh.scale.setScalar(state.length * scale / model.length);
    model.animate(state.tail+state.phase,state.effort,state.feeding,habitat==='moon');
  }

  function update(dt) {
    if (closed) return;
    context.quiet=!!quiet?.matches;
    const radius=stepAquarium(actors,Math.min(.1,Math.max(0,dt)),context);
    const { signal,rect } = context;
    const now=context.time*(context.quiet ? .38 : 1);
    water.current(now,viewport.height*app.pixelRatio);
    garden.update(now,camera.aspect);
    const pixel=2*HALF/viewport.height;
    if (signal) {
      const x=(rect.left+rect.width*signal.u-viewport.width*.5)*pixel;
      const y=(viewport.height*.5-rect.top-rect.height*signal.v)*pixel;
      water.signal(signal,x,y,radius*pixel);
    } else water.signal(null);
    for (let i=0;i<actors.length;i++) place(models[i].mesh,models[i],actors[i],rect);
    glimmers.update(models,actors,context.time,dt,app.pixelRatio);
  }

  function sightings() {
    if (closed) return [];
    return actors.map((actor,i)=>{
      const mesh=models[i].mesh;
      mesh.getWorldPosition(probe).project(camera);
      const visible=mesh.visible && mesh.parent===scene && Math.abs(probe.x)<=1 && Math.abs(probe.y)<=1 && Math.abs(probe.z)<=1;
      return { id:actor.id, x:(probe.x+1)*viewport.width*.5, y:(1-probe.y)*viewport.height*.5,
        feeding:actor.feeding,attracted:actor.attracted,visible };
    });
  }

  function hitFish(x,y) {
    let found=null,best=Infinity;
    const list=sightings();
    for (let i=0;i<list.length;i++) {
      const item=list[i], fish=actors[i];
      if (!item.visible) continue;
      const sx=Math.max(18,fish.length*(.213+.24*Math.abs(Math.cos(fish.yaw))));
      const sy=Math.max(16,fish.length*(item.id==='puffer' ? .35 : .248));
      const distance=Math.hypot((item.x-x)/sx,(item.y-y)/sy);
      if (distance<=1 && distance<best) { best=distance; found=item.id; }
    }
    return found;
  }

  function touch(x,y) {
    if (closed) return null;
    const signal=aquariumSignal(context.rect,x,y,false);
    if (!signal) return null;
    const hit=hitFish(x,y);
    context.signal=signal;
    update(0);
    return hit;
  }

  function feed(x,y) {
    if (closed) return false;
    const { rect }=context;
    const signal=aquariumSignal(rect,x ?? rect.left+rect.width*.5,y ?? rect.top+rect.height*.5,true);
    if (!signal) return false;
    context.signal=signal;
    update(0);
    return true;
  }

  function clearSignal() {
    if (closed) return;
    context.signal=null;
    update(0);
  }

  function snapshot() {
    if (closed || app.view !== api || !viewport.width || !viewport.height) return null;
    try {
      const dpi=Math.min(2400/viewport.width,Math.max(1280/viewport.width,app.renderer.getPixelRatio()));
      water.current(context.time*(context.quiet ? .38 : 1),viewport.height*dpi);
      glimmers.update(models,actors,context.time,0,dpi);
      return aquariumPhoto(app.renderer,scene,camera,viewport);
    } catch { return null; }
    finally { update(0); }
  }

  function stats() {
    let triangles=0,draws=0;
    scene.traverseVisible(obj=>{
      if (!obj.geometry) return;
      draws++;
      if (obj.isMesh) triangles+=(obj.geometry.index?.count || obj.geometry.attributes.position.count)/3*(obj.isInstancedMesh ? obj.count : 1);
    });
    return { habitat,fish:fish.slice(),count:actors.length,focus:context.focus,time:context.time,rect:{...context.rect},
      signal:context.signal ? {...context.signal} : null,low,closed,draws,triangles,quiet:context.quiet };
  }

  function dispose() {
    if (closed) return;
    closed=true;
    for (const model of models) model.dispose();
    models=[]; actors=[]; context.signal=null; glimmers.dispose(); water.dispose(); garden.dispose(); scene.clear();
  }

  const api={ scene,camera,post:{tilt:0,vig:.115,bloom:.055,sat:1.04},
    sync,onResize,update,touch,feed,clearSignal,sightings,snapshot,stats,dispose,onExit:dispose };
  onResize(viewport.width,viewport.height);
  sync(options);
  return api;
}
