// 做客小屋只共享可见布置。收发双方都重建字段，避免携带相片、印花、留言或存档数据。
import { FLOOR } from '../shared/furniture.js';
import { housePlan } from '../world/house-plan.js';

export function sanitizeInterior(room, house, catalog) {
  const plan = housePlan(house);
  if (!room || plan.level !== house || !Array.isArray(room.placedIn) || room.placedIn.length > plan.area ||
      !Array.isArray(room.wallsIn) || room.wallsIn.length > plan.maxWalls ||
      !room.floorIn || typeof room.floorIn !== 'object' || Array.isArray(room.floorIn)) return null;
  const placedIn = room.placedIn.map(entry => furniture(entry, plan, catalog));
  if (placedIn.includes(null)) return null;
  const floorIn = {};
  for (const [key, id] of Object.entries(room.floorIn)) {
    const [x, z] = key.split(',').map(Number);
    if (!/^\d{1,3},\d{1,3}$/.test(key) || key !== x + ',' + z || x >= plan.cols || z >= plan.rows ||
        typeof id !== 'string' || !Object.hasOwn(FLOOR, id) || FLOOR[id].erase) return null;
    floorIn[key] = id;
  }
  const occupied = new Set();
  const wallsIn = room.wallsIn.map(entry => partition(entry, plan, occupied));
  return wallsIn.includes(null) ? null : { placedIn, floorIn, wallsIn };
}

function furniture(entry, plan, catalog) {
  const { id, gx, gz, rot = 0, lightOn, swatch } = entry || {};
  if (typeof id !== 'string' || !Object.hasOwn(catalog, id) || catalog[id].outdoorOnly || catalog[id].building ||
      !Number.isInteger(rot) || rot < 0 || rot > 3 || !Number.isInteger(gx) || !Number.isInteger(gz)) return null;
  const [width, depth] = catalog[id].size;
  if (gx < 0 || gz < 0 || gx + (rot % 2 ? depth : width) > plan.cols || gz + (rot % 2 ? width : depth) > plan.rows) return null;
  if (lightOn !== undefined && typeof lightOn !== 'boolean') return null;
  if (swatch !== undefined && (!Number.isInteger(swatch) || swatch < 0 || swatch > 10)) return null;
  return { id, gx, gz, rot, ...(lightOn !== undefined && { lightOn }), ...(swatch !== undefined && { swatch }) };
}

function partition(entry, plan, occupied) {
  const { kind, axis, gx, gz } = entry || {};
  if (!['wall', 'door'].includes(kind) || !['x', 'z'].includes(axis) ||
      !Number.isInteger(gx) || !Number.isInteger(gz) || gx < 0 || gz < 0) return null;
  const length = kind === 'door' ? plan.doorLength : plan.wallLength;
  const horizontal = axis === 'x';
  if (horizontal ? gx + length > plan.cols || gz < 1 || gz >= plan.rows
    : gz + length > plan.rows || gx < 1 || gx >= plan.cols) return null;
  for (let i = 0; i < length; i++) {
    const key = [axis, horizontal ? gx + i : gx, horizontal ? gz : gz + i].join(':');
    if (occupied.has(key)) return null;
    occupied.add(key);
  }
  return { kind, axis, gx, gz };
}
