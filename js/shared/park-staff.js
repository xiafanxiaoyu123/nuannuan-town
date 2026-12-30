// 星梦海湾游乐园 Phase 4：员工状态机、Work Roster 分岛排班、休息室插件、治安追捕、大秀耗材与生涯三阶奖杯。
// 纯共享规则模块：零 DOM/Three/core 依赖，严格遵循单向 DAG（仅导入 catalog / scenery / economy）。
import {
  STAFF_ROLES, staffRoleOf,
  STAFFROOM_ADDONS, staffroomAddonOf,
  WORK_ROSTERS, workRosterOf,
  SHOW_FX_NODES, showFxNodeOf,
  CAREER_TIERS, careerTierOf,
  THOUGHT_ACTIONS,
  syncStaffListFromLegacy, syncLegacyStaffCounts,
  normalizeStaffList, validStaffList,
  normalizeStaffroomAddons, validStaffroomAddons,
  normalizeDamagedScenery, validDamagedScenery,
  normalizeCareerClaims, validCareerClaims,
  normalizeCustomRosters, validCustomRosters,
} from './park-ops-catalog.js';
import {
  sceneryOf, connectedPathTiles, rideSpot, rideBody,
} from './park-scenery.js';
import { sceneryUid, calcParkNetSummary } from './park-economy.js';

export {
  syncStaffListFromLegacy, syncLegacyStaffCounts,
  normalizeStaffList, validStaffList,
  normalizeStaffroomAddons, validStaffroomAddons,
  normalizeDamagedScenery, validDamagedScenery,
  normalizeCareerClaims, validCareerClaims,
  normalizeCustomRosters, validCustomRosters,
};

const SERVED_SHOPS = new Set(['food', 'drink', 'gift']);
const FW_COST = { none: 0, willow: 3, hearts: 4, macaron: 5, kiku: 5, botan: 5, momo: 6, nikki: 6, duo: 7 };
const LIGHT_COST = { none: 0, pink: 2, gold: 2, rainbow: 3, water: 4, stars: 5 };

function ensureParkOps(data) {
  data.park ||= { v: 1, tickets: 0, earned: 0, scenery: [], rep: { mood: 60, visitors: 0 } };
  const park = data.park;
  park.ops ||= {};
  const list = syncStaffListFromLegacy(park.ops);
  park.ops.staffList = list;
  return { park, ops: park.ops, list };
}

function validRosterId(park, rosterId) {
  if (workRosterOf(rosterId)) return true;
  return Boolean((park?.ops?.customRosters || []).some((r) => r.id === rosterId));
}

// —— 1. Work Roster 地理围栏 ——

export function rosterContains(park, rosterId, x, z) {
  if (!rosterId || rosterId === 'all') return true;
  if (rosterId === 'core') return z >= -21 && Math.hypot(x, z + 2) <= 27;
  if (rosterId === 'lagoon') return z < -21 && Math.abs(x) <= 15;
  if (rosterId === 'sky') return x <= -14 && z <= -12;
  if (rosterId === 'aurora') return x >= 14 && z <= -12;
  const custom = (park?.ops?.customRosters || []).find((c) => c.id === rosterId);
  return custom ? Math.hypot(x - custom.x, z - custom.z) <= custom.r : true;
}

// —— 2. 员工休息室插件与空间加成 ——

function resolveStaffroomUid(park, idxOrUid) {
  if (Number.isInteger(idxOrUid)) {
    const e = park?.scenery?.[idxOrUid];
    return e?.[0] === 'sv_staffroom' ? sceneryUid(e) : '';
  }
  if (typeof idxOrUid !== 'string' || !idxOrUid) return '';
  const match = (park?.scenery || []).find((e) => e?.[0] === 'sv_staffroom' && sceneryUid(e) === idxOrUid);
  return match ? idxOrUid : (idxOrUid.startsWith('sc_sv_staffroom_') ? idxOrUid : '');
}

export function staffroomAddonAt(park, idxOrUid) {
  const uid = resolveStaffroomUid(park, idxOrUid);
  const map = park?.ops?.staffroomAddons;
  const raw = (uid && map?.[uid]) || (Number.isInteger(idxOrUid) ? map?.[idxOrUid] : null) || 'none';
  return staffroomAddonOf(raw) || STAFFROOM_ADDONS[0];
}

export function bestStaffroomAddonMults(park, x = null, z = null) {
  const hasPos = Number.isFinite(x) && Number.isFinite(z);
  let energyMult = 1, trainDiscount = 0, cctvMult = 1;
  const sc = park?.scenery || [];
  let foundRoom = false;
  for (let i = 0; i < sc.length; i++) {
    const e = sc[i];
    if (e?.[0] !== 'sv_staffroom') continue;
    foundRoom = true;
    const addon = staffroomAddonAt(park, i);
    trainDiscount = Math.max(trainDiscount, addon.trainDiscount || 0);
    if (!hasPos || Math.hypot(x - e[1], z - e[2]) <= 24) {
      energyMult = Math.max(energyMult, addon.energyMult || 1);
      cctvMult = Math.max(cctvMult, addon.cctvMult || 1);
    }
  }
  if (!foundRoom && !hasPos && park?.ops?.staffroomAddons) {
    for (const id of Object.values(park.ops.staffroomAddons)) {
      const a = staffroomAddonOf(id);
      if (!a) continue;
      energyMult = Math.max(energyMult, a.energyMult || 1);
      trainDiscount = Math.max(trainDiscount, a.trainDiscount || 0);
      cctvMult = Math.max(cctvMult, a.cctvMult || 1);
    }
  }
  return { energyMult, trainDiscount, cctvMult };
}

// —— 3. 商铺售货员在岗营业判定（严格兼容旧档） ——

export function shopOpenStatus(park, crowd, shopIdx) {
  const entry = Number.isInteger(shopIdx) ? park?.scenery?.[shopIdx] : null;
  const def = sceneryOf(entry?.[0]);
  if (!entry || !def?.shop || !SERVED_SHOPS.has(def.shop.serve)) {
    return { open: true, reason: 'open' };
  }
  const ops = park?.ops || {};
  const list = Array.isArray(ops.staffList) ? ops.staffList : [];
  const rtList = Array.isArray(crowd?.staffRuntime) ? crowd.staffRuntime : [];
  const hasVendorCfg = (Number(ops.staff?.vendor) || 0) > 0
    || list.some((m) => m.role === 'vendor' && m.state !== 'resigned')
    || rtList.some((m) => m.role === 'vendor' && m.state !== 'resigned');
  if (!hasVendorCfg && !ops.strictVendors) return { open: true, reason: 'open' };

  const vendors = mergeVendorStates(list, rtList, Number(ops.staff?.vendor) || 0);
  const shopUid = sceneryUid(entry);
  const working = vendors.filter((v) => v.state === 'working');
  const direct = working.find((v) => v.shopUid === shopUid);
  if (direct) return { open: true, reason: 'open', vendorUid: direct.uid, vendorName: '商铺售货员' };

  // 为所有“未配备专属在岗售货员”的商铺按顺序分配富余机动售货员
  const dedicatedShops = new Set(working.filter((v) => v.shopUid).map((v) => v.shopUid));
  const pool = working.filter((v) => !v.shopUid);
  const sc = park?.scenery || [];
  for (let i = 0; i < sc.length; i++) {
    const se = sc[i];
    const sDef = sceneryOf(se?.[0]);
    if (!sDef?.shop || !SERVED_SHOPS.has(sDef.shop.serve)) continue;
    const sUid = sceneryUid(se);
    if (dedicatedShops.has(sUid)) continue;
    const matchIdx = pool.findIndex((v) => rosterContains(park, v.rosterId, se[1], se[2]));
    const picked = matchIdx >= 0 ? pool.splice(matchIdx, 1)[0] : null;
    if (i === shopIdx) {
      if (picked) return { open: true, reason: 'open', vendorUid: picked.uid, vendorName: '商铺售货员' };
      const boundOff = vendors.find((v) => v.shopUid === shopUid) || vendors[0] || null;
      return { open: false, reason: 'unmanned', vendorUid: boundOff?.uid || null, vendorName: '商铺售货员' };
    }
  }
  return { open: true, reason: 'open' };
}

function mergeVendorStates(list, rtList, legacyLv) {
  const byUid = new Map();
  for (const m of list) if (m.role === 'vendor' && m.state !== 'resigned') byUid.set(m.uid, { ...m });
  for (const rt of rtList) {
    if (rt.role !== 'vendor') continue;
    if (rt.state === 'resigned') { byUid.delete(rt.uid); continue; }
    byUid.set(rt.uid, { ...(byUid.get(rt.uid) || {}), ...rt });
  }
  const out = [...byUid.values()];
  if (!out.length && legacyLv > 0) {
    out.push({ uid: 'staff_vendor_1', role: 'vendor', lv: legacyLv, rosterId: 'all', state: 'working', shopUid: null });
  }
  return out;
}

// —— 4. 员工 CRUD 与休息室插件操作 ——

export function hireStaffMember(data, roleId, rosterId = 'all', shopUid = null) {
  const role = staffRoleOf(roleId);
  if (!role) return { ok: false, message: '未知员工岗位' };
  const { park, ops, list } = ensureParkOps(data);
  if (list.length >= 24) return { ok: false, message: '员工名册已满（上限 24 人）' };
  if (!validRosterId(park, rosterId)) return { ok: false, message: '未知排班分区' };
  if ((data.coins || 0) < role.hireCost) {
    return { ok: false, message: `噗灵不够，雇佣「${role.name}」需要 ${role.hireCost} 噗灵` };
  }
  data.coins = (data.coins || 0) - role.hireCost;
  let seq = list.filter((m) => m.role === roleId).length + 1;
  let uid = `staff_${roleId}_${seq}`;
  while (list.some((m) => m.uid === uid)) { seq++; uid = `staff_${roleId}_${seq}`; }
  const member = {
    uid, role: roleId, lv: 1, energy: 100, happy: 88, rosterId, state: 'working',
    shopUid: typeof shopUid === 'string' && shopUid ? shopUid : null,
  };
  list.push(member);
  ops.staffList = list;
  ops.staff = syncLegacyStaffCounts(list);
  return { ok: true, uid, member, role: roleId, name: role.name, level: 1, cost: role.hireCost, coins: data.coins };
}

export function trainStaffMember(data, staffUid) {
  const { park, ops, list } = ensureParkOps(data);
  const m = list.find((x) => x.uid === staffUid && x.state !== 'resigned');
  if (!m) return { ok: false, message: '未找到该在职员工' };
  const role = staffRoleOf(m.role);
  if (!role || m.lv >= role.maxLevel) return { ok: false, message: '该员工已达最高培训等级 ★5' };
  const { trainDiscount } = bestStaffroomAddonMults(park);
  const cost = Math.max(10, Math.round(role.trainCost * m.lv * (1 - trainDiscount)));
  if ((data.coins || 0) < cost) return { ok: false, message: `噗灵不够，培训需要 ${cost} 噗灵` };
  data.coins = (data.coins || 0) - cost;
  m.lv += 1;
  m.happy = Math.min(100, Math.round((m.happy + 8) * 10) / 10);
  ops.staff = syncLegacyStaffCounts(list);
  return { ok: true, uid: m.uid, member: m, role: m.role, name: role.name, lv: m.lv, level: m.lv, cost, discountApplied: trainDiscount, coins: data.coins };
}

export function fireStaffMember(data, staffUid) {
  const { ops, list } = ensureParkOps(data);
  const idx = list.findIndex((x) => x.uid === staffUid);
  if (idx < 0) return { ok: false, message: '未找到该员工' };
  const [removed] = list.splice(idx, 1);
  ops.staffList = list;
  const legacy = syncLegacyStaffCounts(list);
  if (Object.keys(legacy).length) ops.staff = legacy; else delete ops.staff;
  return { ok: true, uid: staffUid, role: removed.role, leftCount: list.length };
}

export function assignStaffRoster(data, staffUid, rosterId) {
  const { park, list } = ensureParkOps(data);
  const m = list.find((x) => x.uid === staffUid && x.state !== 'resigned');
  if (!m) return { ok: false, message: '未找到该在职员工' };
  if (!validRosterId(park, rosterId)) return { ok: false, message: '未知排班分区' };
  m.rosterId = rosterId;
  return { ok: true, uid: m.uid, rosterId, member: m };
}

export function setStaffroomAddon(data, idxOrUid, addonId) {
  const addon = staffroomAddonOf(addonId);
  if (!addon) return { ok: false, message: '未知休息室插件' };
  const park = (data.park ||= { v: 1, tickets: 0, earned: 0, scenery: [], rep: { mood: 60, visitors: 0 } });
  const uid = resolveStaffroomUid(park, idxOrUid);
  if (!uid) return { ok: false, message: '未找到对应的员工休息室' };
  park.ops ||= {};
  const curId = park.ops.staffroomAddons?.[uid] || 'none';
  if (curId === addon.id) return { ok: true, uid, addonId: addon.id, addon, cost: 0, coins: data.coins || 0 };
  if ((data.coins || 0) < addon.cost) return { ok: false, message: `噗灵不够，安装「${addon.name}」需要 ${addon.cost} 噗灵` };
  data.coins = (data.coins || 0) - addon.cost;
  park.ops.staffroomAddons ||= {};
  if (addon.id === 'none') delete park.ops.staffroomAddons[uid];
  else park.ops.staffroomAddons[uid] = addon.id;
  if (!Object.keys(park.ops.staffroomAddons).length) delete park.ops.staffroomAddons;
  return { ok: true, uid, addonId: addon.id, addon, cost: addon.cost, coins: data.coins || 0 };
}

// —— 5. 治安威胁与安全分 ——

export function spawnSecurityThreat(crowd, kind = 'pickpocket', x = 0, z = 0) {
  if (!crowd) return null;
  const safeKind = kind === 'vandal' ? 'vandal' : 'pickpocket';
  crowd.threats ||= [];
  if (crowd.threats.length >= 16) return null;
  crowd.nextThreatId = (crowd.nextThreatId || 1);
  const th = {
    id: crowd.nextThreatId++, kind: safeKind,
    x: Math.round((Number(x) || 0) * 100) / 100,
    z: Math.round((Number(z) || 0) * 100) / 100,
    t: crowd.t || 0, active: true, pursuedBy: null,
  };
  crowd.threats.push(th);
  return th;
}

export function securitySafetyScore(park, crowd = null) {
  const sc = park?.scenery || [];
  const cctvs = sc.filter((e) => e?.[0] === 'sv_cctv' || sceneryOf(e?.[0])?.security);
  const list = Array.isArray(crowd?.staffRuntime) ? crowd.staffRuntime : syncStaffListFromLegacy(park?.ops);
  const guards = list.filter((m) => m.role === 'security' && m.state !== 'resigned' && m.state !== 'strike');
  let guardBonus = 0;
  for (const g of guards) guardBonus += 6 + Math.min(4, (g.lv || 1));
  let cctvBonus = 0;
  for (const c of cctvs) {
    const mult = bestStaffroomAddonMults(park, c[1], c[2]).cctvMult;
    cctvBonus += 5 * mult;
  }
  const threats = Array.isArray(crowd?.threats) ? crowd.threats.filter((t) => t.active !== false) : [];
  let penalty = 0;
  for (const t of threats) penalty += t.kind === 'vandal' ? 15 : 12;
  const dmgCount = Object.keys(park?.ops?.damagedScenery || {}).length;
  penalty += dmgCount * 8;
  const crowdRisk = (crowd?.visitors?.length || 0) >= 26 && !guards.length && !cctvs.length ? 6 : 0;
  const arrestBonus = Math.min(8, (crowd?.securityStats?.arrests || 0) * 2);
  return Math.max(0, Math.min(100, Math.round(82 + Math.min(15, guardBonus) + Math.min(15, cctvBonus) + arrestBonus - penalty - crowdRisk)));
}

// —— 6. 员工状态机步进（寻路、回血、罢工/离职、分岗作业、CCTV 追捕） ——

function findReachableStaffroom(park, staffTiles, rt) {
  const sc = park?.scenery || [];
  const rooms = [];
  for (let i = 0; i < sc.length; i++) {
    if (sc[i]?.[0] === 'sv_staffroom') rooms.push({ idx: i, x: sc[i][1], z: sc[i][2], inRoster: rosterContains(park, rt.rosterId, sc[i][1], sc[i][2]) });
  }
  if (!rooms.length) return null;
  rooms.sort((a, b) => (a.inRoster === b.inRoster ? Math.hypot(a.x - rt.x, a.z - rt.z) - Math.hypot(b.x - rt.x, b.z - rt.z) : (a.inRoster ? -1 : 1)));
  const hasRealPathNet = staffTiles.length > 1;
  for (const rm of rooms) {
    if (!hasRealPathNet) return rm;
    const nearRoomTile = staffTiles.some(([tx, tz]) => Math.hypot(tx - rm.x, tz - rm.z) <= 5.5);
    const nearMeTile = staffTiles.some(([tx, tz]) => Math.hypot(tx - rt.x, tz - rt.z) <= 5.5);
    if (nearRoomTile && (nearMeTile || Math.hypot(rm.x - rt.x, rm.z - rt.z) <= 8)) return rm;
  }
  return null;
}

function stepToward(rt, gx, gz, speed, dt, staffTiles) {
  const dx = gx - rt.x, dz = gz - rt.z, d = Math.hypot(dx, dz);
  if (d <= 0.05) return;
  let tx = gx, tz = gz;
  if (staffTiles.length > 2 && d > 3.2) {
    const onStaff = staffTiles.some(([px, pz, , , kind]) => kind === 'staff' && Math.hypot(px - rt.x, pz - rt.z) < 1.3);
    if (onStaff) speed *= 1.15;
    let bestTile = null, bestCost = Infinity;
    for (const [px, pz] of staffTiles) {
      const sd = Math.hypot(px - rt.x, pz - rt.z);
      if (sd < 0.35 || sd > 1.75) continue;
      const gd = Math.hypot(px - gx, pz - gz);
      if (gd >= d - 0.05) continue;
      const cost = gd + sd * 0.08;
      if (cost < bestCost) { bestCost = cost; bestTile = [px, pz]; }
    }
    if (bestTile) { tx = bestTile[0]; tz = bestTile[1]; }
  }
  const mx = tx - rt.x, mz = tz - rt.z, md = Math.hypot(mx, mz) || 1;
  const step = Math.min(md, speed * dt);
  rt.x = Math.round((rt.x + (mx / md) * step) * 100) / 100;
  rt.z = Math.round((rt.z + (mz / md) * step) * 100) / 100;
}

function emitResignThought(crowd, rt) {
  const name = staffRoleOf(rt.role)?.name || '员工';
  const tip = THOUGHT_ACTIONS.resign.tip;
  const line = `${name}长期过劳且无休息室回血，已无奈辞职离岗…`;
  crowd.staffEvents ||= [];
  crowd.staffEvents.push({ type: 'resign', uid: rt.uid, role: rt.role, t: crowd.t || 0 });
  crowd.resignedCount = (crowd.resignedCount || 0) + 1;
  crowd.log ||= [];
  crowd.log.push({ t: crowd.t || 0, id: 'resign', ride: name, tip, who: '人事播报' });
  if (crowd.log.length > 160) crowd.log.shift();
  crowd.thoughtWindow ||= [];
  crowd.thoughtWindow.push({ t: crowd.t || 0, id: 'resign', ride: name, tip, who: '人事播报' });
  const v = crowd.visitors?.find((o) => !o.gone);
  if (v) v.thought = { id: 'resign', icon: '😮‍💨', line, tip, until: (crowd.t || 0) + 8 };
}

function performRoleDuty(rt, park, crowd, dt, staffTiles, samples) {
  if (rt.role === 'janitor') {
    const sc = park.scenery || [];
    for (let i = 0; i < sc.length; i++) {
      if (sc[i]?.[0] !== 'sv_toilet' || !rosterContains(park, rt.rosterId, sc[i][1], sc[i][2])) continue;
      const st = crowd.shopStatsByUid?.[sceneryUid(sc[i])] || crowd.shopStats?.[i];
      if (st && st.dirt > 0) st.dirt = Math.max(0, Math.round((st.dirt - dt * 3.0 * rt.lv) * 10) / 10);
      if (park.ops?.restroomDirty && (st?.dirt || 0) <= 5) {
        delete park.ops.restroomDirty[i];
        if (!Object.keys(park.ops.restroomDirty).length) delete park.ops.restroomDirty;
      }
    }
    const lits = (crowd.litter || []).filter((l) => rosterContains(park, rt.rosterId, l.x, l.z));
    if (lits.length) {
      lits.sort((a, b) => Math.hypot(a.x - rt.x, a.z - rt.z) - Math.hypot(b.x - rt.x, b.z - rt.z));
      const t = lits[0];
      stepToward(rt, t.x, t.z, 2.8, dt, staffTiles);
      if (Math.hypot(t.x - rt.x, t.z - rt.z) <= 2.6 || (rt._dutyT = (rt._dutyT || 0) + dt) >= Math.max(0.8, 3.4 - rt.lv * 0.5)) {
        rt._dutyT = 0;
        const idx = crowd.litter.indexOf(t);
        if (idx >= 0) crowd.litter.splice(idx, 1);
      }
      return;
    }
    for (let i = 0; i < sc.length; i++) {
      if (sc[i]?.[0] !== 'sv_toilet' || !rosterContains(park, rt.rosterId, sc[i][1], sc[i][2])) continue;
      const st = crowd.shopStatsByUid?.[sceneryUid(sc[i])] || crowd.shopStats?.[i];
      if ((st?.dirt || 0) > 10 || park.ops?.restroomDirty?.[i]) {
        stepToward(rt, sc[i][1], sc[i][2], 2.5, dt, staffTiles);
        if (st) st.dirt = Math.max(0, Math.round((st.dirt - 30 * dt * rt.lv) * 10) / 10);
        return;
      }
    }
    return;
  }
  if (rt.role === 'mechanic') {
    const dmgMap = park.ops?.damagedScenery;
    if (dmgMap && Object.keys(dmgMap).length) {
      const sc = park.scenery || [];
      let best = null, bestD = Infinity;
      for (const e of sc) {
        const uid = sceneryUid(e);
        if (!dmgMap[uid] || !rosterContains(park, rt.rosterId, e[1], e[2])) continue;
        const d = Math.hypot(e[1] - rt.x, e[2] - rt.z);
        if (d < bestD) { bestD = d; best = { x: e[1], z: e[2], uid }; }
      }
      if (best) {
        stepToward(rt, best.x, best.z, 3.0, dt, staffTiles);
        if (Math.hypot(best.x - rt.x, best.z - rt.z) <= 3.0) {
          delete dmgMap[best.uid];
          if (!Object.keys(dmgMap).length) delete park.ops.damagedScenery;
        }
        return;
      }
    }
    if (park.ops?.wear) {
      for (const [rideId, wear] of Object.entries(park.ops.wear)) {
        if (wear <= 0) continue;
        const sp = rideSpot(park, rideId), ep = !sp ? rideBody(rideId, samples || {}, park)?.queue : null;
        const rx = sp ? sp.at[0] : (ep?.[0] ?? 0), rz = sp ? sp.at[2] : (ep?.[1] ?? 0);
        if (!rosterContains(park, rt.rosterId, rx, rz)) continue;
        stepToward(rt, rx, rz, 2.4, dt, staffTiles);
        const left = Math.max(0, Math.round((wear - 1.2 * rt.lv * dt) * 10) / 10);
        if (left <= 0) delete park.ops.wear[rideId]; else park.ops.wear[rideId] = left;
        return;
      }
    }
    return;
  }
  if (rt.role === 'entertainer') {
    for (const v of crowd.visitors || []) {
      if (v.gone || !rosterContains(park, rt.rosterId, v.x, v.z)) continue;
      if (Math.hypot(v.x - rt.x, v.z - rt.z) <= 7.5) {
        v.mood = Math.min(100, (v.mood ?? 65) + 1.8 * (1 + (rt.lv - 1) * 0.2) * dt);
        v.patience = Math.min(100, (v.patience ?? 100) + 12 * dt);
      }
    }
    return;
  }
  if (rt.role === 'security') {
    const cctvs = (park.scenery || []).filter((e) => e?.[0] === 'sv_cctv' || sceneryOf(e?.[0])?.security);
    const activeThreats = (crowd.threats || []).filter((t) => t.active !== false && rosterContains(park, rt.rosterId, t.x, t.z));
    let target = null, bestD = Infinity;
    for (const th of activeThreats) {
      let detectR = 9;
      for (const c of cctvs) {
        if (Math.hypot(c[1] - th.x, c[2] - th.z) <= 18 || Math.hypot(c[1] - rt.x, c[2] - rt.z) <= 18) {
          detectR = Math.max(detectR, 18 * bestStaffroomAddonMults(park, c[1], c[2]).cctvMult);
        }
      }
      const d = Math.hypot(th.x - rt.x, th.z - rt.z);
      if (d <= detectR && d < bestD) { bestD = d; target = th; }
    }
    if (target) {
      rt.pursueId = target.id;
      target.pursuedBy = rt.uid;
      stepToward(rt, target.x, target.z, 4.4 + rt.lv * 0.35, dt, staffTiles);
      if (Math.hypot(target.x - rt.x, target.z - rt.z) < 1.8) {
        target.active = false;
        crowd.threats = (crowd.threats || []).filter((t) => t.id !== target.id && t.active !== false);
        crowd.securityStats ||= { arrests: 0, thefts: 0, vandalisms: 0 };
        crowd.securityStats.arrests++;
        rt.pursueId = null;
        for (const v of crowd.visitors || []) {
          if (!v.gone && Math.hypot(v.x - rt.x, v.z - rt.z) <= 10) {
            v.mood = Math.min(100, (v.mood ?? 65) + 8);
            v.patience = 100;
          }
        }
      }
      return;
    }
    rt.pursueId = null;
    for (const v of crowd.visitors || []) {
      if (!v.gone && rosterContains(park, rt.rosterId, v.x, v.z) && Math.hypot(v.x - rt.x, v.z - rt.z) <= 7.5) {
        v.patience = Math.min(100, (v.patience ?? 100) + 15 * dt);
      }
    }
    return;
  }
  if (rt.role === 'vendor' && rt.shopUid) {
    const shop = (park.scenery || []).find((e) => sceneryUid(e) === rt.shopUid);
    if (shop) stepToward(rt, shop[1], shop[2], 2.5, dt, staffTiles);
  }
}

export function stepParkStaff(crowd, dt, env = {}) {
  const park = env?.park;
  if (!crowd || !park || !(dt > 0)) return;
  const ops = park.ops || {};
  const listSrc = Array.isArray(ops.staffList) && ops.staffList.length ? ops.staffList.filter((m) => m.state !== 'resigned') : syncStaffListFromLegacy(ops);
  crowd.staffRuntime ||= [];
  const staffTiles = connectedPathTiles(park, { includeStaff: true });

  // 同步新增/解雇成员至 runtime
  const aliveUids = new Set(listSrc.map((m) => m.uid));
  crowd.staffRuntime = crowd.staffRuntime.filter((rt) => aliveUids.has(rt.uid));
  for (const m of listSrc) {
    let rt = crowd.staffRuntime.find((x) => x.uid === m.uid);
    if (!rt) {
      const startTile = staffTiles.find(([px, pz]) => rosterContains(park, m.rosterId, px, pz)) || staffTiles[0] || [0, 12];
      rt = {
        uid: m.uid, role: m.role, lv: m.lv, energy: m.energy ?? 100, happy: m.happy ?? 85,
        rosterId: m.rosterId || 'all', state: m.state || 'working', shopUid: m.shopUid || null,
        x: startTile[0], z: startTile[1], roomIdx: null, pursueId: null,
      };
      crowd.staffRuntime.push(rt);
    } else {
      rt.lv = m.lv;
      rt.rosterId = m.rosterId || 'all';
      rt.shopUid = m.shopUid || null;
      if (Number.isFinite(m.energy) && Math.abs(m.energy - rt.energy) > 25 && m.state === rt.state) rt.energy = m.energy;
    }
  }

  let rem = Math.min(30, dt);
  while (rem > 0.0001) {
    const step = Math.min(0.25, rem);
    rem -= step;
    for (const rt of crowd.staffRuntime) {
      if (rt.state === 'resigned') continue;
      const room = findReachableStaffroom(park, staffTiles, rt);
      if (rt.state === 'working') {
        rt.energy = Math.max(0, rt.energy - (rt.role === 'vendor' ? 2.1 : 2.5) * step);
        if (rt.energy < 22) {
          if (room) { rt.state = 'seek_rest'; rt.roomIdx = room.idx; }
          else if (rt.energy <= 0) rt.state = 'strike';
        }
        if (rt.state === 'working') performRoleDuty(rt, park, crowd, step, staffTiles, env.samples);
      } else if (rt.state === 'seek_rest') {
        if (!room) {
          rt.energy = Math.max(0, rt.energy - 3.0 * step);
          if (rt.energy <= 0) rt.state = 'strike';
        } else {
          stepToward(rt, room.x, room.z, 2.7, step, staffTiles);
          rt.energy = Math.max(0, rt.energy - 0.6 * step);
          if (Math.hypot(room.x - rt.x, room.z - rt.z) <= 2.6) { rt.state = 'resting'; rt.roomIdx = room.idx; }
          else if (rt.energy <= 0) rt.state = 'strike';
        }
      } else if (rt.state === 'resting') {
        const addon = staffroomAddonAt(park, rt.roomIdx ?? -1);
        rt.energy = Math.min(100, rt.energy + 18 * (addon.energyMult || 1) * step);
        rt.happy = Math.min(100, rt.happy + 5 * step);
        if (rt.energy >= 88) rt.state = 'working';
      } else if (rt.state === 'strike') {
        if (room) { rt.state = 'seek_rest'; rt.roomIdx = room.idx; continue; }
        rt.happy = Math.max(0, rt.happy - 18 * step);
        if (rt.happy < 15) {
          rt.state = 'resigned';
          emitResignThought(crowd, rt);
        }
      }
    }
  }

  // 回写状态与清除离职人员
  const resignedUids = new Set(crowd.staffRuntime.filter((r) => r.state === 'resigned').map((r) => r.uid));
  crowd.staffRuntime = crowd.staffRuntime.filter((r) => r.state !== 'resigned');
  if (Array.isArray(park.ops?.staffList)) {
    for (const m of park.ops.staffList) {
      const rt = crowd.staffRuntime.find((r) => r.uid === m.uid);
      if (rt) {
        m.energy = Math.round(rt.energy * 10) / 10;
        m.happy = Math.round(rt.happy * 10) / 10;
        m.state = rt.state;
      }
    }
    if (resignedUids.size) {
      park.ops.staffList = park.ops.staffList.filter((m) => !resignedUids.has(m.uid));
      const legacy = syncLegacyStaffCounts(park.ops.staffList);
      if (Object.keys(legacy).length) park.ops.staff = legacy; else delete park.ops.staff;
    }
  } else if (resignedUids.size && park.ops?.staff) {
    for (const uid of resignedUids) {
      const m = listSrc.find((x) => x.uid === uid);
      if (m) delete park.ops.staff[m.role];
    }
    if (!Object.keys(park.ops.staff).length) delete park.ops.staff;
  }
}

// —— 7. Display Sequencer 耗材闭环 & 生涯阶梯奖杯 ——

export function showCost(show) {
  let total = 30;
  for (const b of Array.isArray(show?.beats) ? show.beats : []) {
    if (!b) continue;
    total += FW_COST[b.fw] ?? 4;
    total += LIGHT_COST[b.light] ?? 2;
    total += showFxNodeOf(b.fx)?.cost || 0;
  }
  return Math.min(180, Math.round(total));
}

function splitCareerArgs(arg2, arg3) {
  const looksLikeCrowd = arg2 && typeof arg2 === 'object'
    && ('visitors' in arg2 || 'staffRuntime' in arg2 || 'threats' in arg2 || 'securityStats' in arg2);
  return looksLikeCrowd ? { samples: {}, runtime: arg2 } : { samples: arg2 || {}, runtime: arg3 || null };
}

export function evaluateCareerTiers(rawData, samplesOrRuntime = {}, maybeRuntime = null) {
  const { samples, runtime } = splitCareerArgs(samplesOrRuntime, maybeRuntime);
  const park = rawData?.park ? rawData.park : (rawData || {});
  const net = calcParkNetSummary(park, runtime, samples);
  const profit = net.netProfit || 0;
  const visitors = (runtime?.visitors || []).filter((v) => !v.gone);
  const mood = visitors.length
    ? Math.round(visitors.reduce((n, v) => n + (v.mood ?? 65), 0) / visitors.length)
    : Math.round(Number(park?.rep?.mood ?? 60));
  const safety = securitySafetyScore(park, runtime);
  const staffSrc = Array.isArray(runtime?.staffRuntime) && runtime.staffRuntime.length
    ? runtime.staffRuntime : (Array.isArray(park?.ops?.staffList) ? park.ops.staffList : []);
  const staffMorale = staffSrc.length
    ? Math.round(staffSrc.reduce((n, m) => n + (m.happy ?? 85), 0) / staffSrc.length) : 100;
  const claims = Array.isArray(park?.ops?.careerClaims) ? park.ops.careerClaims : [];
  return CAREER_TIERS.map((tier) => {
    const done = profit >= tier.minProfit && mood >= tier.minMood && safety >= tier.minSafety && staffMorale >= 50;
    const claimed = claims.includes(tier.id);
    return {
      ...tier, done, claimed, profit, mood, safety, staffMorale,
      progress: `净利 ${profit}/${tier.minProfit} · 满意 ${mood}%/${tier.minMood}% · 治安 ${safety}/${tier.minSafety}`,
    };
  });
}

export function claimCareerTier(data, tierId, samplesOrRuntime = {}, maybeRuntime = null) {
  const tier = careerTierOf(tierId);
  if (!tier) return { ok: false, message: '未知生涯阶梯' };
  const park = (data.park ||= { v: 1, tickets: 0, earned: 0, scenery: [], rep: { mood: 60, visitors: 0 } });
  park.ops ||= {};
  if (park.ops.careerClaims?.includes(tierId)) return { ok: false, message: `「${tier.name}」已授勋领取` };
  const status = evaluateCareerTiers(data, samplesOrRuntime, maybeRuntime).find((t) => t.id === tierId);
  if (!status?.done) {
    return { ok: false, message: `暂未达到「${tier.name}」授勋条件（${status?.progress || ''}）` };
  }
  data.coins = (data.coins || 0) + tier.coins;
  park.tickets = (park.tickets || 0) + tier.tickets;
  park.earned = (park.earned || 0) + tier.tickets;
  park.ops.careerClaims = [...new Set([...(park.ops.careerClaims || []), tierId])];
  return {
    ok: true, id: tier.id, name: tier.name, coins: tier.coins, tickets: tier.tickets,
    totalCoins: data.coins, totalTickets: park.tickets, careerClaims: park.ops.careerClaims,
  };
}
