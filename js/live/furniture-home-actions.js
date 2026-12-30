// 自宅家具 3D 空间可达性检测、灯具材质克隆与坐卧姿态恢复子模块。
import { S, bus } from '../core/state.js';
import { DECO, CLOTH } from '../data.js';
import { outfitToLook } from '../models/character.js';
import { YARD_LEVEL_HEIGHT, yardLevel, yardSurfaceAt, yardFootprint } from '../world/yard-building.js';

export const RADIUS = 0.36;
export const SEATS = {
  chair: { top: 0.56, z: 0.06 },
  sofa: { top: 0.6, z: 0.1, xs: [-0.68, 0, 0.68] },
  n_bean: { top: 0.59, z: 0.23 },
  ottoman: { top: 0.53, z: 0.06 },
  hammock: { top: 0.68, z: 0.06 },
  bench: { top: 0.56, z: 0.08, xs: [-0.45, 0.45] },
  swing: { top: 0.65, z: 0.05 },
};
export const LAMPS = new Set(['floorlamp', 'n_lamp', 'lamp', 'post']);
export const READERS = new Set(['bookshelf', 'desk']);
export const SUPPORTED = new Set([
  ...Object.keys(SEATS), ...LAMPS, ...READERS,
  'bed', 'vanity', 'wardrobe', 'sideboard', 'piano', 'catbed', 'dining', 'coffee',
  'tv', 'fireplace', 'windowseat', 'teacart', 'musicbox',
  'kitchen_stove', 'kitchen_fridge', 'kitchen_island', 'flower_vase', 'photo_frame',
  'fountain', 'goldfountain', 'wishing', 'momohut', 'birdbath', 'easel', 'gramophone', 'beehive', 'scarecrow',
]);
for (const def of Object.values(typeof DECO === 'object' && DECO ? DECO : {})) {
  if (def.seat && !SEATS[def.id]) SEATS[def.id] = def.seat;
  if (def.lamp) LAMPS.add(def.id);
  if (def.seat || def.lamp || def.act) SUPPORTED.add(def.id);
}
export const MOVEMENT = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

export function createHomeSpatialRuntime(town, owners) {
  const disposedLampMaterials = new WeakSet();
  let pointCache = new WeakMap(), collisionStamp = [];
  const decors = () => [town.decors.house, town.decors.home, town.decors.build].filter(Boolean);
  const currentDecor = () => ['house', 'home', 'build'].includes(town.zone) ? town.decors[town.zone] : null;
  const owner = rec => owners.get(rec) || decors().find(d => d.entries.includes(rec));
  const placeKey = rec => [owner(rec)?.cfg?.key || town.zone, rec.e.id, rec.e.gx, rec.e.gz, rec.e.level || 0].join('.');
  const floorHeight = rec => owner(rec)?.cfg.freeBuild ? yardLevel(rec.e) * YARD_LEVEL_HEIGHT : 0;
  const context = rec => { const decor = rec ? owner(rec) : currentDecor() || town.decors.house; return { decor, y: rec ? floorHeight(rec) : decor?.cfg.freeBuild ? town.pos.y : 0 }; };
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const present = rec => !!owner(rec)?.entries.includes(rec) && rec.obj.parent === town.scene;
  const sameFloor = rec => owner(rec) === currentDecor() && Math.abs(town.pos.y - floorHeight(rec)) < .08;
  const local = (rec, x, z) => {
    const a = rec.obj.rotation.y, c = Math.cos(a), s = Math.sin(a);
    return { x: rec.obj.position.x + c * x + s * z, z: rec.obj.position.z - s * x + c * z };
  };
  const ignored = (rect, rec) => !!rec?.rect?.includes(rect);
  function obstacles(x0, x1, z0, z1, radius, ignore, ctx) {
    const surfaces = ctx?.decor?.cfg?.freeBuild ? ctx.decor.structures.filter(e => {
      if (!['yard_slab', 'yard_foundation', 'yard_stairs', 'yard_roof_flat'].includes(e.id)) return false;
      const f = yardFootprint(e, DECO), lot = ctx.decor.lot;
      return f.x1 + lot.x0 >= x0 - radius && f.x0 + lot.x0 <= x1 + radius && f.z1 + lot.z0 >= z0 - radius && f.z0 + lot.z0 <= z1 + radius;
    }) : null;
    return {
      rects: town.rects.filter(r => !ignored(r, ignore) && r.x1 >= x0 - radius && r.x0 <= x1 + radius && r.z1 >= z0 - radius && r.z0 <= z1 + radius),
      circles: town.circles.filter(c => c.x + c.r >= x0 - radius && c.x - c.r <= x1 + radius && c.z + c.r >= z0 - radius && c.z - c.r <= z1 + radius),
      surfaces,
    };
  }
  function blocked(x, z, radius = RADIUS, ignore = null, nearby = null, ctx = context(ignore)) {
    const lot = ctx.decor.lot;
    if (x < lot.x0 + radius || x > lot.x0 + lot.cols - radius || z < lot.z0 + radius || z > lot.z0 + lot.rows - radius) return true;
    if (ctx.decor.cfg.freeBuild) for (const [dx, dz] of [[0, 0], [-radius, 0], [radius, 0], [0, -radius], [0, radius]]) {
      const y = yardSurfaceAt(nearby?.surfaces || ctx.decor.structures, DECO, x + dx - lot.x0, z + dz - lot.z0, ctx.y);
      if (Math.abs(y - ctx.y) > .08) return true;
    }
    for (const rect of (nearby?.rects || town.rects)) {
      if (ignored(rect, ignore)) continue;
      if (ctx.decor.cfg.freeBuild && rect.y0 !== undefined && (ctx.y + 1.65 <= rect.y0 + .03 || ctx.y >= rect.y1 - (rect.walkable ? .25 : .03))) continue;
      const dx = Math.max(rect.x0 - x, 0, x - rect.x1), dz = Math.max(rect.z0 - z, 0, z - rect.z1);
      if (dx * dx + dz * dz < radius * radius - 1e-8) return true;
    }
    return (nearby?.circles || town.circles).some(c => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + radius) ** 2);
  }
  function clearSegment(a, b, radius = RADIUS, ignore = null, ctx = context(ignore)) {
    const nearby = obstacles(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), radius, ignore, ctx);
    const n = Math.max(1, Math.ceil(distance(a, b) / 0.1));
    for (let i = 0; i <= n; i++) if (blocked(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, radius, ignore, nearby, ctx)) return false;
    return true;
  }
  function points(rec) {
    if (!rec?.e) return [];
    const stamp = [town.rects, town.rects.length, town.circles, town.circles.length, town.decors.house?.connectionRevision, town.decors.build?.connectionRevision];
    if (stamp.some((value, i) => value !== collisionStamp[i])) { pointCache = new WeakMap(); collisionStamp = stamp; }
    if (pointCache.has(rec)) return pointCache.get(rec);
    const id = rec.e.id, [rawW, rawD] = DECO[id].size;
    const fit = rec.obj.userData.furnitureFit, sx = fit?.scaleX ?? 1, sz = fit?.scaleZ ?? 1;
    const w = rawW * sx, d = rawD * sz, front = d / 2 + .48;
    let pts;
    if (SEATS[id]) pts = (SEATS[id].xs || [0]).map(x => ({ ...local(rec, x * sx, front), seat: local(rec, x * sx, SEATS[id].z * sz) }));
    else if (LAMPS.has(id) || id === 'bed') pts = [[0, front], [w / 2 + 0.48, 0], [-w / 2 - 0.48, 0], ...(id === 'bed' ? [] : [[0, -front]])].map(([x, z]) => local(rec, x, z));
    else pts = [0, -w * 0.27, w * 0.27].map(x => local(rec, x, front));
    const ctx = context(rec);
    const result = pts.filter(p => !blocked(p.x, p.z, RADIUS, null, null, ctx) &&
      ((!ctx.decor.cfg.freeBuild && !p.seat) || clearSegment(p, p.seat || rec.obj.position, p.seat ? .32 : .16, rec, ctx)));
    pointCache.set(rec, result); return result;
  }
  function approach(rec) {
    if (!present(rec) || !sameFloor(rec)) return null;
    return points(rec).filter(p => distance(town.pos, p) < 1.45 && clearSegment(town.pos, p, RADIUS, null, context(rec))).sort((a, b) => distance(a, town.pos) - distance(b, town.pos))[0] || null;
  }
  function releaseLamp(record) {
    record.lampLook = null;
    if (!record.lamp) return;
    for (const { mesh, original } of record.lamp.meshes) mesh.material = original;
    for (const material of record.lamp.clones.values()) if (!disposedLampMaterials.has(material)) material.dispose();
    record.lamp = null;
  }
  function lampMaterials(record) {
    if (record.lamp) return record.lamp;
    const meshes = [], clones = new Map();
    record.rec.obj.traverse(mesh => {
      if (!mesh.isMesh) return;
      const original = mesh.material, all = Array.isArray(original) ? original : [original];
      const clone = material => {
        if (!material.emissive || material.emissive.getHex() === 0) return material;
        if (!clones.has(material)) {
          const copy = material.clone(); copy.addEventListener('dispose', () => disposedLampMaterials.add(copy)); clones.set(material, copy);
        }
        return clones.get(material);
      };
      const next = all.map(clone);
      if (next.some((m, i) => m !== all[i])) { meshes.push({ mesh, original }); mesh.material = Array.isArray(original) ? next : next[0]; }
    });
    return (record.lamp = { meshes, clones });
  }
  function lampDim(rec) {
    const dims = S.live?.homeLife?.light?.dim;
    return dims?.[placeKey(rec)] || dims?.[rec.e.id] || 'warm';
  }
  function updateLamp(record) {
    if (!LAMPS.has(record.rec.e.id)) return;
    const on = record.rec.e.lightOn !== false;
    const dim = lampDim(record.rec);
    const preset = S.live?.homeLife?.light?.preset || '';
    if (record.lampLook?.on === on && record.lampLook.dim === dim && record.lampLook.preset === preset) return;
    record.lampLook = { on, dim, preset };
    if (!record.lamp && on && dim === 'warm' && preset !== 'tea') return;
    const dimMul = dim === 'cool' ? 1.18 : 1.0;
    for (const [original, material] of lampMaterials(record).clones) {
      material.emissiveIntensity = on ? original.emissiveIntensity * dimMul : 0;
      material.color.copy(original.color);
      if (on && material.emissive && original.emissive) {
        material.emissive.copy(original.emissive);
        if (dim === 'cool') material.emissive.lerp({ r: 0.85, g: 0.95, b: 1.0 }, 0.45);
        else if (preset === 'tea') material.emissive.lerp({ r: 1.0, g: 0.82, b: 0.55 }, 0.35);
      }
      if (!on) material.color.multiplyScalar(0.5);
    }
    record.rec.obj.traverse(node => {
      if (node.isLight) {
        if (node.userData._baseIntensity === undefined) node.userData._baseIntensity = node.intensity || 1;
        node.intensity = on ? node.userData._baseIntensity * dimMul : 0;
      }
    });
  }
  function exitPoint(state) {
    const ctx = context(state.rec), before = state.beforePos || state.point;
    if (!ctx.decor.cfg.freeBuild) return before;
    const replacement = ctx.decor.entries.find(rec => rec.e.id === state.rec.e.id && rec.e.gx === state.gx && rec.e.gz === state.gz && rec.e.rot === state.rot && floorHeight(rec) === state.height);
    const body = replacement || state.rec;
    const candidates = [before];
    if (present(state.rec)) candidates.push(...points(state.rec));
    for (const p of candidates) if (p && !blocked(p.x, p.z, RADIUS, null, null, ctx) && clearSegment(town.pos, p, .32, body, ctx)) return p;
    for (const radius of [.5, 1, 1.5, 2]) for (let i = 0; i < 16; i++) {
      const p = { x: before.x + Math.cos(i * Math.PI / 8) * radius, z: before.z + Math.sin(i * Math.PI / 8) * radius };
      if (!blocked(p.x, p.z, RADIUS, null, null, ctx) && clearSegment(town.pos, p, .32, body, ctx)) return p;
    }
    return null;
  }
  function applySleepLook() {
    const currentLook = outfitToLook(S.outfit, { fabricThumb: S.dye?.dressPrints?.[S.outfit.dress]?.thumb });
    const sleepDress = { ...CLOTH.d_reunion, name: '云朵睡衣', top: '#dce8ff', inner: '#f5f8ff', sleeve: '#c4d7f5', ruffle: '#f5f8ff', ruffleTrim: '#a9bfe8', skirt: '#aac3ed', skirtLen: 0.42, flare: 1.08, cuff: '#a9bfe8', belt: '#9ab4e2', under: '#f5f8ff' };
    const sleepShoes = { ...CLOTH.s_reunion, color: '#a9bfe8', sole: '#7e9bd1', sock: '#f5f8ff', sockBow: '#9ab4e2' };
    town.player.setLook({ ...currentLook, dress: sleepDress, shoes: sleepShoes, acc: CLOTH.a_none, back: CLOTH.b_none });
  }
  const resetCache = () => { pointCache = new WeakMap(); };
  return { decors, currentDecor, owner, placeKey, floorHeight, context, distance, present, sameFloor, blocked, clearSegment, points, approach, releaseLamp, lampDim, updateLamp, exitPoint, applySleepLook, resetCache };
}
