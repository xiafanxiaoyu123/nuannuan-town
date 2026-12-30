// 甜心咖啡屋萃取机下方的杯子：把冲泡状态画在杯里，不只靠指示灯颜色。
//   idle 空杯（看得见杯底）/ brewing 出液细流 + 液面随进度上升 / ready 满杯（咖啡金棕油脂、茶面一片薄荷）
//   golden 拉花期（咖啡奶泡爱心、茶面蜂蜜旋纹 + 杯碟金边）/ burnt 煮过头（深色溢出挂在杯壁、碟里积液、冒灰烟）
// 纯模型：group.userData.fill 是可按进度缩放的液面，userData.stream 是出液细流；状态推进由咖啡屋场景负责。
import { cbox, cyl, sph, torus, group, mat } from '../core/kit.js';
import { openCyl } from './kitchen-rush-items.js';

const CUP_R = 0.1, CUP_H = 0.14;
const LOOK = {
  coffee: { cup: '#fffaf5', liquid: '#6b3f24', top: '#c98d55', burnt: '#2a1a12', saucer: '#ffd6e4', glass: false },
  tea: { cup: '#e8fbff', liquid: '#d9a441', top: '#f1c96a', burnt: '#5a3a14', saucer: '#d9f5e5', glass: true },
};
export const BREW_CUP_STAGES = ['idle', 'brewing', 'ready', 'golden', 'burnt'];

export function brewCup(kind, stage) {
  const L = LOOK[kind] || LOOK.coffee;
  const g = group();
  const goldRim = stage === 'golden';
  g.add(cyl(0.17, 0.15, 0.02, L.saucer, 0, 0, 0, { seg: 20 }));
  if (goldRim) g.add(torus(0.165, 0.008, mat('#ffd24f', { emissive: '#ffb300', ei: 0.35, metal: 0.4, rough: 0.3 }), 0, 0.021, 0, { rx: Math.PI / 2, cast: false }));
  const cupMat = L.glass ? { opacity: 0.55, rough: 0.15 } : { rough: 0.35 };
  g.add(cyl(CUP_R * 0.8, CUP_R * 0.8, 0.012, L.glass ? '#ffffff' : L.cup, 0, 0.02, 0, { seg: 18, ...cupMat }));
  g.add(openCyl(CUP_R, CUP_R * 0.8, CUP_H, L.cup, 0.02, cupMat));
  g.add(torus(0.042, 0.011, L.cup, CUP_R + 0.03, 0.02 + CUP_H * 0.55, 0, { ...cupMat, cast: false }));
  const top = 0.02 + CUP_H * 0.9;
  if (stage === 'idle') return g;
  // 液面：一块与杯口同径的薄圆柱，brewing 时由场景按进度改 y 缩放
  const liquidCol = stage === 'burnt' ? L.burnt : L.liquid;
  const fill = group(0, 0.03, 0);
  fill.add(cyl(CUP_R * 0.76, CUP_R * 0.76, 1, liquidCol, 0, 0, 0, { seg: 18, cast: false }));
  fill.scale.y = stage === 'brewing' ? 0.01 : top - 0.03;
  g.add(fill);
  g.userData.fill = fill;
  g.userData.fillMax = top - 0.03;
  if (stage === 'brewing') {
    const stream = cyl(0.012, 0.012, 0.14, mat(L.liquid, { opacity: 0.85 }), 0, top - 0.02, 0, { seg: 8, cast: false });
    g.add(stream);
    g.userData.stream = stream;
    return g;
  }
  if (stage === 'ready' || stage === 'golden') {
    g.add(cyl(CUP_R * 0.92, CUP_R * 0.92, 0.008, L.top, 0, top, 0, { seg: 18, cast: false }));
    if (kind === 'coffee') {
      if (goldRim) {
        // 奶泡爱心：两颗圆 + 一个尖
        g.add(cyl(0.028, 0.028, 0.006, '#fff8ee', -0.018, top + 0.006, -0.012, { seg: 12, cast: false }));
        g.add(cyl(0.028, 0.028, 0.006, '#fff8ee', 0.018, top + 0.006, -0.012, { seg: 12, cast: false }));
        g.add(cbox(0.038, 0.006, 0.038, '#fff8ee', 0, top + 0.006, 0.014, { ry: Math.PI / 4, cast: false }));
      } else g.add(cyl(0.035, 0.035, 0.005, '#e8c49a', 0.01, top + 0.005, 0.01, { seg: 12, cast: false }));
    } else if (goldRim) {
      g.add(torus(0.045, 0.006, '#ffcf5a', 0, top + 0.006, 0, { rx: Math.PI / 2, cast: false }));
      g.add(cbox(0.03, 0.006, 0.02, '#ff9fbd', 0.02, top + 0.008, -0.01, { r: 0.006, ry: 0.6, cast: false }));
    } else g.add(cbox(0.05, 0.006, 0.026, '#6fcf8a', 0.015, top + 0.006, 0, { r: 0.008, ry: 0.5, cast: false }));
    return g;
  }
  // burnt：溢出挂壁 + 碟里积液 + 灰烟
  for (const a of [0.4, 2.3, 4.1]) g.add(cbox(0.03, 0.08, 0.012, L.burnt, Math.sin(a) * (CUP_R + 0.004), top - 0.04, Math.cos(a) * (CUP_R + 0.004), { r: 0.006, ry: a, cast: false }));
  g.add(cyl(0.15, 0.15, 0.006, L.burnt, 0.01, 0.02, 0.02, { seg: 18, cast: false }));
  const smoke = mat('#7a7470', { opacity: 0.55 });
  for (const [x, y, r] of [[0.01, top + 0.1, 0.05], [-0.03, top + 0.2, 0.065]]) g.add(sph(r, smoke, x, y, 0, { cast: false }));
  return g;
}

// 开店计划里选的拉花图腾：俯看一只杯子，奶泡画出天鹅、大喵、郁金香或星芒
const MILK = '#fff8ee';
const foam = (r, x, z, sx = 1, sz = 1) => { const m = cyl(r, r, 0.02, MILK, x, 0.315, z, { seg: 18, cast: false }); m.scale.set(sx, 1, sz); return m; };
const LATTE_ART = {
  swan: () => [foam(0.11, 0.05, 0.06, 1.3, 0.8), foam(0.075, 0.13, -0.01, 1.2, 0.7), ...[[-0.09, 0.02], [-0.12, -0.05], [-0.1, -0.12], [-0.05, -0.15]].map(([x, z]) => foam(0.038, x, z)), cbox(0.05, 0.02, 0.025, '#f4a03a', 0, 0.325, -0.145, { r: 0.008, cast: false })],
  momo: () => [foam(0.15, 0, 0.03, 1.1, 0.95), ...[-1, 1].map((s) => cbox(0.1, 0.02, 0.1, MILK, s * 0.11, 0.325, -0.1, { r: 0.02, ry: 0.78, cast: false })), ...[-1, 1].map((s) => cyl(0.022, 0.022, 0.012, '#6b3f24', s * 0.06, 0.335, 0, { seg: 10, cast: false })), cyl(0.018, 0.018, 0.012, '#ff8fb1', 0, 0.335, 0.055, { seg: 10, cast: false })],
  tulip: () => [foam(0.1, 0, 0.08, 1.5, 0.55), foam(0.085, 0, -0.01, 1.35, 0.6), foam(0.07, 0, -0.1, 1, 0.85), cbox(0.022, 0.02, 0.16, MILK, 0, 0.32, 0.12, { r: 0.008, cast: false })],
  star: () => [...[0, 1.047, 2.094].map((ry) => cbox(0.36, 0.02, 0.055, MILK, 0, 0.318, 0, { r: 0.01, ry, cast: false })), foam(0.08, 0, 0), cyl(0.035, 0.035, 0.012, '#ffd24f', 0, 0.335, 0, { seg: 12, cast: false })],
};
export function latteArtCup(id) {
  const g = group();
  g.add(cyl(0.38, 0.34, 0.04, '#ffd6e4', 0, 0, 0, { seg: 24 }), cyl(0.28, 0.2, 0.28, '#fffaf5', 0, 0.03, 0, { seg: 24 }), cyl(0.255, 0.255, 0.02, '#b5743f', 0, 0.3, 0, { seg: 24, cast: false }), torus(0.09, 0.028, '#fffaf5', 0.31, 0.18, 0));
  g.add(...(LATTE_ART[id] || LATTE_ART.swan)());
  return g;
}

// 暖心特调：杯色和杯面小物件分出四款（月亮可可、姜汁暖火、薄荷叶、玫瑰）
const WARM_LOOK = {
  starry_cocoa: ['#6f7fd0', '#7a4a34', () => [sph(0.12, '#ffe27a', 0, 0.36, 0, { cast: false }), sph(0.1, '#7a4a34', 0.07, 0.4, 0.03, { cast: false }), sph(0.03, '#fff6d8', -0.15, 0.33, 0.08, { cast: false })]],
  ginger_latte: ['#f39a4a', '#ffcf7a', () => [sph(0.1, '#ff7a3c', 0, 0.36, 0, { cast: false }), sph(0.07, '#ffb347', 0, 0.45, 0, { cast: false }), sph(0.04, '#ffe27a', 0, 0.52, 0, { cast: false })]],
  mint_breeze: ['#8fd9b4', '#a9d97a', () => [-1, 1].map((s) => cbox(0.17, 0.035, 0.1, '#3fae76', s * 0.07, 0.36, 0, { r: 0.045, ry: s * 0.5, rz: s * 0.4, cast: false }))],
  rose_velvet: ['#ff9fbd', '#ffe1ea', () => [sph(0.11, '#ee5a7c', 0, 0.35, 0, { cast: false }), ...[0, 2.1, 4.2].map((a) => sph(0.07, '#ff8aa6', Math.sin(a) * 0.09, 0.34, Math.cos(a) * 0.09, { cast: false }))]],
};
export function warmDrinkCup(id) {
  const [cup, liquid, deco] = WARM_LOOK[id] || WARM_LOOK.starry_cocoa, g = group();
  g.add(cyl(0.27, 0.22, 0.3, cup, 0, 0, 0, { seg: 24 }), cyl(0.24, 0.24, 0.02, liquid, 0, 0.3, 0, { seg: 24, cast: false }), torus(0.1, 0.032, cup, 0.31, 0.16, 0));
  g.add(...deco());
  return g;
}
