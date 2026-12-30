// 经营类店铺的奶油白桦微缩舞台（Diorama Stage）与低矮开放式阶梯延伸副台（Low Stepped Side Counters）：
// 1) 多层倒角奶油木底座 + 暖蜜木包边 + 圆润四角木脚 + 柔和玫瑰灰接触阴影垫；
// 2) 可选 o.shelves = { left, right }（无顶棚、无高立柱的吧台齐平开放式三阶浅木副台），
//    返回层板世界坐标计算器 stage.userData.shelves（同时挂于 scene.userData.shopShelves），分担主台面工具防误触。
import { THREE, cbox, box, cyl, group } from '../core/kit.js';

function buildWingShelf(side, cx, w, cz, cfg = {}) {
  const sx = side === 'left' ? -1 : 1;
  const sw = cfg.w ?? 1.62;
  const sd = cfg.d ?? 1.16;
  const localX = cfg.x ?? sx * (w / 2 - 0.22);
  const localZ = cfg.z ?? (cz + 0.52);
  const ry = cfg.ry ?? (-sx * 0.18);
  const tiers = cfg.tiers ?? [0.84, 0.98, 1.12];
  const tierZ = cfg.tierZ ?? [0.36, -0.02, -0.40];
  const bodyCol = cfg.body ?? '#fff8f0';
  const plankCol = cfg.wood ?? '#f3cfa8';
  const trimCol = cfg.trim ?? cfg.awning ?? (sx < 0 ? '#ffa6c4' : '#7adbb8');

  const g = group(localX, 0, localZ);
  g.rotation.y = ry;

  // 低矮开放式储物木柜底座（与主吧台齐平，无高立柱与顶棚遮挡）
  g.add(
    box(sw, tiers[0] - 0.04, sd, bodyCol, 0, 0, -0.02, { r: 0.08, cast: false }),
    cbox(sw + 0.05, 0.06, sd + 0.05, plankCol, 0, tiers[0] - 0.02, -0.02, { r: 0.03, cast: false }),
  );

  // 前中后拉开进深的三阶浅木托盘 + 前沿防滑饰条
  tiers.forEach((ty, i) => {
    const tz = tierZ[i] ?? 0;
    const td = 0.34;
    if (i > 0) {
      const riserH = Math.max(0.08, ty - tiers[0] + 0.02);
      g.add(box(sw - 0.04, riserH, td - 0.04, bodyCol, 0, tiers[0] - 0.02, tz, { r: 0.03, cast: false }));
    }
    g.add(
      cbox(sw + 0.04, 0.055, td, plankCol, 0, ty, tz, { r: 0.022, cast: false }),
      cbox(sw - 0.08, 0.024, 0.028, trimCol, 0, ty + 0.045, tz + td / 2 - 0.026, { r: 0.012, cast: false }),
    );
  });

  const cos = Math.cos(ry), sin = Math.sin(ry);
  const toWorld = (lx, ly, lz) => ({
    x: cx + localX + lx * cos + lz * sin,
    y: ly,
    z: localZ - lx * sin + lz * cos,
  });
  const slotWorld = (tierIdx = 0, u = 0, yLift = 0.04) => {
    const idx = Math.max(0, Math.min(tiers.length - 1, tierIdx));
    const lx = u * (sw * 0.36);
    const lz = tierZ[idx] ?? 0;
    return toWorld(lx, tiers[idx] + yLift, lz);
  };
  const topBoundY = tiers[tiers.length - 1] + 0.18;
  const outer = toWorld(sx * (sw * 0.52), tiers[0], tierZ[0] ?? 0.36);
  const backTop = toWorld(sx * (sw * 0.48), topBoundY, tierZ[tiers.length - 1] ?? -0.40);
  return {
    side, group: g, x: cx + localX, z: localZ, ry, w: sw, d: sd, tiers, tierZ, slotWorld,
    boundsPoints: [
      [outer.x, 0.82, outer.z + 0.2],
      [backTop.x, topBoundY, backTop.z - 0.16],
    ],
  };
}

// o：{ w 地台宽, cx 地台中心 x（默认 0）, z0 地台后沿, z1 地台前沿, street 人行道后沿（false = 不建街边）, shelves 左右侧架配置 }
export function buildShopStage(scene, o) {
  const w = o.w, cx = o.cx ?? 0, z0 = o.z0, z1 = o.z1, zs = o.street ?? z0 - 3.2;
  const depth = z1 - z0, cz = (z0 + z1) / 2;
  const floorCol = o.floor ?? '#fff6ea';
  const plankCol = o.plank ?? '#f2dec6';
  const trimCol = o.trim ?? '#e6bc94';
  const skirtCol = o.skirt ?? '#c6956d';
  const footCol = o.foot ?? '#a67652';
  const shadowCol = o.shadowPad ?? '#ead9e2';
  const stage = group(cx, 0, 0);

  // 1) 底座柔和接触阴影垫
  const padZ0 = o.street === false ? z0 - 0.45 : zs - 0.4;
  const padZ1 = z1 + 0.52;
  const padW = (o.street === false ? w : w + 3.2) + 0.9;
  stage.add(cbox(padW, 0.04, padZ1 - padZ0, shadowCol, 0, -0.76, (padZ0 + padZ1) / 2, { r: 0.2, cast: false, receive: false }));

  // 2) 奶油蜜木地台底座
  stage.add(
    box(w, 0.42, depth, floorCol, 0, -0.42, cz, { r: 0.14, cast: false }),
    cbox(w + 0.18, 0.1, depth + 0.18, trimCol, 0, -0.07, cz, { r: 0.05, cast: false }),
    box(w - 0.36, 0.26, depth - 0.36, skirtCol, 0, -0.68, cz, { r: 0.1, cast: false }),
  );
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      stage.add(cyl(0.24, 0.19, 0.16, footCol, sx * (w / 2 - 0.55), -0.78, cz + sz * (depth / 2 - 0.55), { seg: 10, cast: false }));
    }
  }

  // 3) 台面镶嵌木地板条 + 前沿迎宾压条
  const planks = Math.max(4, Math.round(w / 1.05)), pw = (w - 0.24) / planks;
  for (let i = 0; i < planks; i += 2) {
    stage.add(cbox(pw - 0.05, 0.026, depth - 0.28, plankCol, -(w - 0.24) / 2 + pw * (i + 0.5), 0.0, cz, { r: 0.01, cast: false }));
  }
  stage.add(cbox(Math.min(w * 0.46, 5.2), 0.024, 0.14, trimCol, 0, 0.004, z1 - 0.1, { r: 0.01, cast: false }));

  // 4) 可选左右八字阶梯备料/出餐架（参考《飞机大厨》《沙威玛传奇》）
  const shelves = { left: null, right: null, boundsPoints: [] };
  if (o.shelves) {
    const cfg = o.shelves === true ? { left: {}, right: {} } : o.shelves;
    for (const side of ['left', 'right']) {
      if (!cfg[side]) continue;
      const built = buildWingShelf(side, cx, w, cz, cfg[side] === true ? {} : cfg[side]);
      stage.add(built.group);
      shelves[side] = built;
      shelves.boundsPoints.push(...built.boundsPoints);
    }
  }
  stage.userData.shelves = shelves;
  scene.userData.shopShelves = shelves;

  scene.add(stage);
  scene.background = new THREE.Color(o.sky ?? '#e8f5ff');
  if (o.street === false) return stage;

  // 5) 街边马卡龙暖石人行道 + 双色路缘石 + 街角繁花木箱 + 暖白铁艺街灯
  const paveCol = o.pavement ?? '#fff5ea';
  const kerbCol = o.kerb ?? '#f6d8e3';
  const sw = w + 3.2, sd = z0 - zs, scz = (z0 + zs) / 2;
  stage.add(
    box(sw, 0.3, sd + 0.24, paveCol, 0, -0.62, scz, { r: 0.12, cast: false }),
    box(sw - 0.28, 0.16, sd, skirtCol, 0, -0.76, scz, { r: 0.08, cast: false }),
    cbox(sw + 0.08, 0.15, 0.26, kerbCol, 0, -0.25, zs - 0.02, { r: 0.05, cast: false }),
  );
  const kerbBlocks = Math.max(4, Math.round(sw / 2.2)), kw = (sw - 0.4) / kerbBlocks;
  for (let i = 0; i < kerbBlocks; i += 2) {
    stage.add(cbox(kw - 0.1, 0.025, 0.22, paveCol, -(sw - 0.4) / 2 + kw * (i + 0.5), -0.168, zs - 0.02, { r: 0.01, cast: false }));
  }
  for (const sx of [-1, 1]) {
    const x = sx * (sw / 2 - 0.95);
    stage.add(
      cbox(1.26, 0.34, 0.88, trimCol, x, -0.16, zs + 0.8, { r: 0.08, cast: false }),
      cbox(1.08, 0.62, 0.72, '#82d9a8', x, 0.18, zs + 0.78, { r: 0.26 }),
      cbox(0.68, 0.48, 0.56, '#a3eac2', x - sx * 0.48, 0.1, zs + 0.96, { r: 0.2 }),
      cbox(0.18, 0.16, 0.18, sx < 0 ? '#ffa6c4' : '#ffd875', x + sx * 0.18, 0.52, zs + 0.72, { r: 0.07, cast: false }),
    );
  }
  const lampX = -(sw / 2 - 2.35), lampZ = zs + 0.52;
  stage.add(
    cyl(0.22, 0.28, 0.22, '#7d6874', lampX, -0.32, lampZ, { seg: 8, cast: false }),
    cyl(0.065, 0.085, 2.95, '#8f7986', lampX, -0.12, lampZ, { seg: 8 }),
    cbox(0.44, 0.36, 0.44, '#fff6d8', lampX, 2.94, lampZ, { r: 0.1, cast: false, emissive: '#ffe094', ei: 0.35 }),
    cbox(0.56, 0.09, 0.56, '#7d6874', lampX, 3.16, lampZ, { r: 0.03, cast: false }),
    cyl(0.08, 0.18, 0.14, '#7d6874', lampX, 3.2, lampZ, { seg: 8, cast: false }),
  );
  return stage;
}
