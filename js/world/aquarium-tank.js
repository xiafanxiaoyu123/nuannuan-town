// 仅替换本人当前场景内已摆好的摆件。预览、联机和访问别人的家都保留原来的静态小鱼。
import { app } from '../core/app.js';
import { account } from '../core/account.js';
import { S, visitLocked } from '../core/state.js';
import { THREE } from '../core/kit.js';
import { aquariumFish, homeSchool } from '../shared/aquarium.js';
import { createAquariumFish } from '../models/aquarium-fish.js';
import { createTankGarden } from '../models/aquarium-garden.js';
import { createTankWater } from '../models/aquarium-water.js';

function privateDecor(game) {
  const { town, visitSession: visit } = game;
  if (app.view !== town || !town.active || town.camMode !== 'play' || game.ui?.title) return null;
  if (visitLocked() || account.activeRoom || visit?.active || visit?._entering || visit?._leaving ||
      (visit?.mode && visit.mode !== 'idle')) return null;
  const decor = town.decors[town.zone];
  return decor && !decor.active ? decor : null;
}

function swimInside(tank, time) {
  for (let i = 0; i < tank.children.length; i++) {
    const mesh = tank.children[i];
    const beat = time * (.72 + .041*i) + i * 2.38;
    const left = i===0 || i===3;
    const x = tank.children.length <= 2 ? .47*Math.sin(beat) : (left ? -.333 : .333) + .173*Math.sin(beat);
    mesh.position.set(x,.694 + (i%2)*.225 + .036*Math.sin(beat*1.93),.081 + .023*Math.cos(beat));
    mesh.rotation.y = -Math.PI*.5 + Math.atan(4*Math.cos(beat));
    if (mesh.name==='aquarium-fish-moon') mesh.rotation.x=.64*Math.cos(mesh.rotation.y);
    mesh.rotation.z = .128*Math.cos(beat*1.83);
  }
}

export function installAquariumTank(game) {
  const { town } = game;
  if (town.aquariumTank) return town.aquariumTank;
  const mounted = new Map();
  let models = [], water = null, garden = null;
  let owner = null, source = null, display = '', refresh = 0, closed = false;
  function detach(rec) {
    const item = mounted.get(rec);
    item.anchor.visible = true; item.tank.removeFromParent(); item.tank.clear();
    item.pane.removeFromParent(); item.plants.removeFromParent();
    mounted.delete(rec);
  }
  function clear() {
    for (const rec of mounted.keys()) detach(rec);
    for (const model of models) model.dispose();
    water?.dispose(); water = null; garden?.dispose(); garden = null;
    models = []; owner = source = null; display = ''; refresh = 0;
  }
  function mount(rec) {
    const anchor = rec.obj.getObjectByName('aquarium-default-school');
    if (!anchor?.parent || !models.length) return;
    const tank = new THREE.Group();
    tank.name = 'aquarium-personal-school'; tank.userData.noMerge = true;
    for (const model of models) {
      const mesh = model.mesh.clone();
      mesh.rotation.order='ZYX';
      mesh.scale.setScalar(.255 / model.length); mesh.raycast = () => {};
      tank.add(mesh);
    }
    const pane=water.mesh.clone(), plants=garden.mesh.clone();
    pane.raycast=plants.raycast=()=>{};
    anchor.visible = false; anchor.parent.add(tank,pane,plants);
    mounted.set(rec,{anchor,tank,pane,plants});
  }
  function sync(decor, ids, habitat) {
    const nearby = [];
    for (const rec of decor.entries) {
      if (rec.e.id !== 'aq_tank' || !rec.obj?.parent) continue;
      const distance = rec.obj.position.distanceToSquared(town.pos);
      if (distance < 19 * 19) nearby.push({ rec, distance });
    }
    const front = nearby.sort((a,b)=>a.distance-b.distance).slice(0,3).map(v=>v.rec);
    for (const rec of mounted.keys()) if (!front.includes(rec)) detach(rec);
    if (!front.length) { if (models.length) clear(); return; }
    if (!models.length) {
      water = createTankWater(habitat);
      garden = createTankGarden(habitat);
      models = ids.map(id=>createAquariumFish(id,true));
      // 收起单个摆件时，家具清理程序不能提前释放其它水缸仍在用的共享资源。
      for (const {mesh} of models) {
        mesh.geometry.userData.shared = true; mesh.material.userData.shared = true;
      }
    }
    for (const rec of front) if (!mounted.has(rec)) mount(rec);
  }
  function select(decor) {
    const ids = homeSchool(S), habitat = S.live?.aquarium?.habitat || 'sunlit';
    const fixtures = Array.isArray(ids) && ids.length && ids.length<=4;
    const available = fixtures ? new Set(aquariumFish(S)) : null;
    const selection = available && ids.every(id=>available.has(id)) ? habitat+'|'+ids.join('|') : '';
    if (owner !== decor || source !== S || display !== selection) clear();
    owner = decor; source = S; display = selection;
    if (selection) sync(decor,ids,habitat);
    refresh = .24;
  }
  function tick(time, dt) {
    if (closed) return;
    const decor = privateDecor(game);
    if (!decor) { if (owner) clear(); return; }
    refresh -= dt;
    if (refresh <= 0 || owner !== decor || source !== S) select(decor);
    if (!models.length) return;
    const moon = S.live?.aquarium?.habitat === 'moon';
    water?.update(time); garden?.update(time);
    for (const [i,model] of models.entries()) model.animate(time*4.6+i,.12,false,moon);
    for (const item of mounted.values()) swimInside(item.tank,time);
  }
  function dispose() {
    if (closed) return;
    closed = true; clear();
    const index = town.ticks.indexOf(tick);
    if (index !== -1) town.ticks.splice(index,1);
    if (town.aquariumTank === api) delete town.aquariumTank;
  }
  const api = { tick, dispose };
  town.ticks.push(tick);
  town.aquariumTank = api;
  return api;
}
