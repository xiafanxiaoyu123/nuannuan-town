// 只持有图标里的临时模型。套装清单取自共鸣规则，摆位坐标是墙角及花径的局部坐标。
import { THREE, glowMats } from '../core/kit.js';
import { ROOM_SETS } from '../shared/home-themes.js';
import { buildDecor } from './props.js';
import { roomStage } from './room-dioramas-stage.js';
import { roomFloor } from './room-dioramas-floor.js';

// [横向、进深、朝向、底面高度]。衣柜门与梳妆镜正面朝向相反，茶几放在地毯上。
const LAYOUT = {
  morning_porch: {
    width: 2.97, depth: 2.51, grass: '#abda89', accent: '#ef9166',
    places: { fence: [-.37,-.96,.14], pot: [-1.03,-.16,.26], tulips: [.69,-.32,.09], mushroom: [-.13,.64,.22] },
  },
  study_window: {
    width: 4.32, depth: 3.18, height: 2.56, window: -.08,
    paper: '#f9e8bd', panel: '#83bcb1', accent: '#448e8c', wood: '#d89962',
    places: { chair: [.19,.40,-2.34], desk: [0,-.72], plant: [-1.32,.29,.24], floorlamp: [1.48,-.66] },
  },
  bird_post: {
    width: 3.96, depth: 3.26, grass: '#a5d596', accent: '#76b5c8',
    places: { lamp: [-1.52,-.52], mailbox: [1.33,.75,.31], bench: [-.32,-.64,.08], birdhouse: [1.33,-.91,.14] },
  },
  cozy_living: {
    width: 5.35, depth: 3.97, height: 2.74, window: .53,
    paper: '#ffebc2', panel: '#e9ae75', accent: '#dc775b', wood: '#e6ac79',
    places: { sofa: [.51,-1.11,-.04], coffee: [.40,.44,0,.045], tv: [-1.77,.51,1.16], rug: [.48,.57] },
  },
  forest_picnic: {
    width: 4.52, depth: 3.76, grass: '#8dc580', accent: '#e9b94d',
    places: { tree: [-1.27,-1.05,.1], hammock: [.66,-1.07,-.04], picnic: [.11,.56,.14], pinwheel: [-1.67,.53,.30] },
  },
  dream_bedroom: {
    width: 5.84, depth: 3.98, height: 2.93, window: .72,
    paper: '#decbea', panel: '#b69acb', accent: '#9568aa', wood: '#da9f87',
    places: { bed: [.46,-.04], vanity: [-1.94,.60,1.14], wardrobe: [-1.66,-1.34,Math.PI], floorlamp: [2.22,-.88] },
  },
  sweet_kitchen: {
    width: 4.92, depth: 3.66, height: 2.63, window: .17,
    paper: '#fff0bd', panel: '#99c8af', accent: '#60a185', wood: '#eac794',
    places: { kitchen_stove: [1.34,-1.03], kitchen_sink: [-.13,-1.03], kitchen_fridge: [-1.68,-1.03], dining: [.29,.70,1.33] },
  },
  bubble_bath: {
    width: 5.10, depth: 3.78, height: 2.73, window: -1.38,
    paper: '#c9ebe8', panel: '#71bdcc', accent: '#4294af', wood: '#b6d9d7',
    places: { bath_tub: [-1.36,.26], bath_vanity: [.46,-1.14], bath_toilet: [1.88,-.92], bath_towelrack: [1.31,.83,.02] },
  },
  garden_tea: {
    width: 5.9, depth: 4.8, grass: '#a2d190', accent: '#e17e9f',
    places: { teaset: [1.04,.94,.16], swing: [1.31,-1.23,-.11], arch: [-1.29,-1.53,.14], fountain: [-1.58,.93] },
  },
};

export function roomDiorama(id) {
  const layout = LAYOUT[id], set = ROOM_SETS.find(s => s.id === id);
  const root = new THREE.Group();
  if (!layout || !set) return root;
  const room = { ...layout, id, footprint: floorShape(layout) };
  const furniture = set.items.map(key => {
    const model = buildDecor(key);
    const [x, z, yaw = 0, y = 0] = room.places[key];
    model.position.set(x,y,z);
    model.rotation.y = yaw;
    model.traverse(daylight);
    model.updateMatrixWorld(true);
    return model;
  });
  root.name = 'room-set:' + id;
  root.add(roomStage(room), roomFloor(room, furniture), ...furniture);
  return root;
}

function floorShape({ width, depth, grass }) {
  const a = width/2, b = depth/2, r = width * (grass ? .093 : .037);
  const s = new THREE.Shape();
  s.moveTo(-a+r,-b);
  s.lineTo(a-r,-b); s.quadraticCurveTo(a,-b,a,-b+r);
  s.lineTo(a,b-r); s.quadraticCurveTo(a,b,a-r,b);
  s.lineTo(-a+r,b); s.quadraticCurveTo(-a,b,-a,b-r);
  s.lineTo(-a,-b+r); s.quadraticCurveTo(-a,-b,-a+r,-b);
  return s;
}

// 日夜系统每帧调整共用灯罩和屏幕。图标不应取决于第一次打开时是白天还是晚上。
function daylight(mesh) {
  const material = mesh.material;
  if (!material?.userData?.dynamicColor) return;
  const light = glowMats.find(row => row.m === material);
  if (!light) return;
  mesh.material = material.clone();
  mesh.material.emissiveIntensity = light.day;
}
