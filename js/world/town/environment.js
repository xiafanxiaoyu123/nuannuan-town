// 灯光、天空和氛围对象的构建与逐帧更新；镇历推进和夜景表现保持同一路径。
// town 参数是原 Town 实例；兼容入口和逐帧顺序见 ../town.js。
import { THREE, cbox, group, mat, glowMats, mergeStatic } from '../../core/kit.js';
import * as P from '../../models/props.js';
import { buildDistantCoast } from '../../models/town-coast.js';
import { app } from '../../core/app.js';
import { S } from '../../core/state.js';
import { installWildlife } from './wildlife.js';
import { clamp, lerp, seeded } from '../../core/util.js';
import { creativeTimePaused } from '../../core/preferences.js';
import { advanceClock } from '../../core/gametime.js';
import { ATMOSPHERE_PRESETS } from '../../core/kernel.js';
import { HOME, HOUSE_POS } from './layout.js';
import { hidesDoorMarker } from './occlusion.js';
import { sampleTownWeather, weatherDay } from '../../shared/town-weather.js';
import { followSky, updateOrbits } from './sky.js';
import { updateStreetWeather } from './street-weather.js';

export { buildSky } from './sky.js';

const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const C = (h) => new THREE.Color(h);
const DEFAULT_SUN_OFF = new THREE.Vector3(-10, 24, 13);

const WATER_COL = Object.freeze({
  dayA: C('#94e4df'),
  nightA: C('#6c91c7'),
  dayB: C('#58b9d4'),
  nightB: C('#3f509c'),
  dayFoam: C('#ffffff'),
  nightFoam: C('#c2c8ff'),
});

const NIGHT_LIGHT_COORDS = Object.freeze([
  [6, 6.2, 4],
  [HOUSE_POS.x, 3, HOUSE_POS.z + 4],
  [-5, 3.2, -9],
  [14.5, 3.2, -9],
  [22, 3.2, 3],
]);

const BFLY_COLORS = Object.freeze(['#ffe27a', '#ffffff', '#c9b6f2', '#8fd0f5', '#ff9fbd']);

// 四时段（破晓、正午、黄昏、星夜）暖调光影关键帧，与微内核 ATMOSPHERE_PRESETS 对齐
const SKY = Object.freeze([
  { t: 0.0, preset: ATMOSPHERE_PRESETS.dawn, top: C('#9ec9ff'), bot: C('#ffdbe6'), sun: C('#ffd9b8'), si: 2.2, hs: C('#fff4f0'), hg: C('#ffd9c8'), hi: 1.0, n: 0.2 },
  { t: 0.1, preset: ATMOSPHERE_PRESETS.noon, top: C('#79c2ff'), bot: C('#dff3ff'), sun: C('#fff4e0'), si: 2.7, hs: C('#f4fbff'), hg: C('#ffe2cf'), hi: 1.2, n: 0 },
  { t: 0.56, preset: ATMOSPHERE_PRESETS.noon, top: C('#79c2ff'), bot: C('#dff3ff'), sun: C('#fff4e0'), si: 2.7, hs: C('#f4fbff'), hg: C('#ffe2cf'), hi: 1.2, n: 0 },
  { t: 0.68, preset: ATMOSPHERE_PRESETS.dusk, top: C('#8f9df2'), bot: C('#ffc6a6'), sun: C('#ffae78'), si: 2.2, hs: C('#ffe2e2'), hg: C('#ffc9b8'), hi: 0.95, n: 0.4 },
  { t: 0.77, preset: ATMOSPHERE_PRESETS.night, top: C('#27295d'), bot: C('#797dba'), sun: C('#aebaff'), si: 1.0, hs: C('#afbeff'), hg: C('#9d97ce'), hi: 1.02, n: 1 },
  { t: 0.93, preset: ATMOSPHERE_PRESETS.night, top: C('#27295d'), bot: C('#797dba'), sun: C('#aebaff'), si: 1.0, hs: C('#afbeff'), hg: C('#9d97ce'), hi: 1.02, n: 1 },
  { t: 1.0, preset: ATMOSPHERE_PRESETS.dawn, top: C('#9ec9ff'), bot: C('#ffdbe6'), sun: C('#ffd9b8'), si: 2.2, hs: C('#fff4f0'), hg: C('#ffd9c8'), hi: 1.0, n: 0.2 },
]);

function smoothstep01(x) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}

export function buildLights(town) {
  town.weather = {};
  town.hemi = new THREE.HemisphereLight(0xffffff, 0xffe9da, 1.9);
  town.sun = new THREE.DirectionalLight(0xfff4e0, 3);
  town.sunOff = DEFAULT_SUN_OFF.clone();
  const s = town.sun;
  s.castShadow = true;
  s.shadow.mapSize.set(app.shadowSize, app.shadowSize);
  const c = s.shadow.camera;
  c.left = -26; c.right = 26; c.top = 26; c.bottom = -26; c.near = 1; c.far = 90;
  s.shadow.bias = -0.0004;
  s.shadow.normalBias = 0.05;
  town.scene.add(town.hemi, s, s.target);
  town.nightLights = NIGHT_LIGHT_COORDS.map(([x, y, z]) => {
    const l = new THREE.PointLight(0xffc98a, 0, 18, 1.5);
    l.position.set(x, y, z);
    l.visible = false;
    town.scene.add(l);
    return l;
  });
}

const CLOUD = {
  top: C('#9eafc8'), horizon: C('#cedee4'), night: C('#373e70'), moon: C('#8089b2'), light: C('#e5f2ff'),
  spring: C('#ffe3e9'), summer: C('#a7e9ff'), autumn: C('#ffdc9c'), winter: C('#d2eaff'),
};

function applyWeather(town, t, n) {
  const outside = town.zone === 'town' || town.zone === 'home';
  const day = outside && town.camMode !== 'title' ? S.gday : 0;
  if (town.forecast?.day !== day) town.forecast = weatherDay(day);
  const { season } = town.forecast;
  const { cloud } = sampleTownWeather(town.forecast, t, town.weather);
  town.skyU.bot.value.lerp(CLOUD[season], (1 - n) * .17);
  town.hemi.intensity += n * .26;
  if (!cloud) return;
  town.skyU.top.value.lerp(CLOUD.top, cloud * (1 - n)).lerp(CLOUD.night, cloud * n);
  town.skyU.bot.value.lerp(CLOUD.horizon, cloud * (1 - n)).lerp(CLOUD.moon, cloud * n);
  town.sun.color.lerp(CLOUD.light, cloud * .48 * (1 - n));
  town.sun.intensity *= 1 - cloud * .4;
  town.hemi.intensity += cloud * .16;
}

export function buildAmbient(town) {
  const rnd = seeded(77);
  installWildlife(town);
  town.coast = buildDistantCoast();
  town.scene.add(town.coast);
  town.clouds = [];
  for (let i = 0; i < 9; i++) {
    const c = P.cloud(1.2 + rnd() * 1.6);
    mergeStatic(c);
    c.position.set(-90 + rnd() * 180, 15 + rnd() * 9, -70 + rnd() * 90);
    c.userData.sp = 0.5 + rnd() * 0.7;
    town.scene.add(c);
    town.clouds.push(c);
  }
  town.balloon = P.balloonAir();
  mergeStatic(town.balloon, [], { bakeColors: true });
  town.balloon.position.set(-38, 15, -34);
  town.balloon.scale.setScalar(1.4);
  town.scene.add(town.balloon);
  // 阳光空气浮尘微粒（Golden Sun-Motes）
  const mr = seeded(88), moteN = 48, motePos = new Float32Array(moteN * 3), moteBase = new Float32Array(moteN * 4);
  for (let i = 0; i < moteN; i++) {
    const x = -28 + mr() * 56, y = 0.6 + mr() * 5.2, z = -16 + mr() * 36, ph = mr() * Math.PI * 2;
    motePos[i * 3] = moteBase[i * 4] = x;
    motePos[i * 3 + 1] = moteBase[i * 4 + 1] = y;
    motePos[i * 3 + 2] = moteBase[i * 4 + 2] = z;
    moteBase[i * 4 + 3] = ph;
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  town.sunMotes = new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xffeab8, size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0.45, depthWrite: false }));
  town.sunMotes.userData.base = moteBase;
  town.sunMotes.userData.renderGlobal = true;
  town.scene.add(town.sunMotes);
  // 花瓣、落叶、雪花和夏夜萤火虫统一由四季系统维护。
  // 蝴蝶
  town.bflies = [];
  for (let i = 0; i < 7; i++) {
    const g = group();
    const hex = BFLY_COLORS[i % BFLY_COLORS.length];
    const m = mat(hex, { side: THREE.DoubleSide, emissive: hex, ei: 0.3 });
    const l = group(0, 0, 0, cbox(0.16, 0.012, 0.2, m, -0.08, 0, 0, { r: 0.005, cast: false }));
    const r = group(0, 0, 0, cbox(0.16, 0.012, 0.2, m, 0.08, 0, 0, { r: 0.005, cast: false }));
    g.add(l, r);
    town.scene.add(g);
    town.bflies.push({ g, l, r, cx: -24 + rnd() * 48, cz: -6 + rnd() * 20, rad: 1 + rnd() * 2, ph: rnd() * 6, sp: 0.5 + rnd() * 0.6 });
  }
}

// 动态管理路灯 PointLight 开关与活跃数量：白天/室内/跨岛彻底关闭 visible，手机夜间仅保留最近 2 盏以限制片元光源着色循环
function updateNightLights(town, n, glowCurve) {
  const lights = town.nightLights;
  if (!lights || !lights.length) return;
  const lampIntensity = glowCurve * 18;
  if (n <= 0.05 || lampIntensity <= 0.005 || town.zone === 'house') {
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      if (l.visible) l.visible = false;
      l.intensity = 0;
    }
    return;
  }

  const usePos = town.camMode === 'play' && town.pos;
  const refX = usePos ? town.pos.x : (town.rig?.x ?? town.pos?.x ?? 0);
  const refZ = usePos ? town.pos.z : (town.zone === 'home' ? HOME.cz : (town.pos?.z ?? 0));
  const maxDist2 = 14400; // 120m 以外（如家/建造岛）不触发小镇路灯

  if (!app.mobile) {
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const dx = l.position.x - refX;
      const dz = l.position.z - refZ;
      const on = dx * dx + dz * dz <= maxDist2;
      if (l.visible !== on) l.visible = on;
      l.intensity = on ? lampIntensity : 0;
    }
    return;
  }

  let b0 = -1, d0 = Infinity;
  let b1 = -1, d1 = Infinity;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const dx = l.position.x - refX;
    const dz = l.position.z - refZ;
    const d2 = dx * dx + dz * dz;
    if (d2 > maxDist2) continue;
    if (d2 < d0) {
      b1 = b0; d1 = d0;
      b0 = i; d0 = d2;
    } else if (d2 < d1) {
      b1 = i; d1 = d2;
    }
  }
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const on = i === b0 || i === b1;
    if (l.visible !== on) l.visible = on;
    l.intensity = on ? lampIntensity : 0;
  }
}

export function applySky(town, dt) {
  if (town.camMode !== 'title' && !(creativeTimePaused() && (town.camMode === 'decor' || town.photoOn))) {
    advanceClock(dt);
  }
  const t = S.clock;
  let i = 0;
  while (i < SKY.length - 2 && t > SKY[i + 1].t) i++;
  const a = SKY[i], b = SKY[i + 1];
  const k = smoothstep01((t - a.t) / (b.t - a.t));
  town.atmosphereId = (k < 0.5 ? a.preset : b.preset).id;
  town.skyU.top.value.lerpColors(a.top, b.top, k);
  town.skyU.bot.value.lerpColors(a.bot, b.bot, k);
  town.sun.color.lerpColors(a.sun, b.sun, k);
  town.sun.intensity = lerp(a.si, b.si, k);
  town.hemi.color.lerpColors(a.hs, b.hs, k);
  town.hemi.groundColor.lerpColors(a.hg, b.hg, k);
  town.hemi.intensity = lerp(a.hi, b.hi, k);
  const n = (town.night = lerp(a.n, b.n, k));
  applyWeather(town, t, n);
  town.scene.fog.color.copy(town.skyU.bot.value);

  // 水面复用静态色彩常量进行零 GC 插值，并在晨昏时段融合天际暖霞倒影
  const twilight = clamp(1 - Math.abs(n - 0.35) / 0.35) * 0.14;
  town.waterU.horizon.value.copy(town.skyU.bot.value);
  town.waterU.colA.value.lerpColors(WATER_COL.dayA, WATER_COL.nightA, n * 0.8);
  town.waterU.colB.value.lerpColors(WATER_COL.dayB, WATER_COL.nightB, n * 0.85);
  town.waterU.foam.value.lerpColors(WATER_COL.dayFoam, WATER_COL.nightFoam, n * 0.6);
  if (twilight > 0.001) {
    town.waterU.colA.value.lerp(town.skyU.bot.value, twilight);
    town.waterU.colB.value.lerp(town.skyU.bot.value, twilight * 0.75);
  }

  town.waterU.uLowDetail.value = app.mobile || app.quality === 'low' ? 1 : 0;
  town.waterU.colB.value.lerp(town.skyU.top.value, town.weather.cloud * .34);
  updateOrbits(town, t);
  // 夜景保留温暖的灯光层次，但压低店铺与路灯的峰值，避免移动网页夜间泛白刺眼。
  const glowCurve = smoothstep01(n * 1.2);
  for (const g of glowMats) g.m.emissiveIntensity = lerp(g.day, g.night * 0.78, glowCurve);
  updateNightLights(town, n, glowCurve);
  // 太阳方位随时间平滑移动并在入夜时柔顺过渡到月光方位
  // 白昼从东到西，夜里再平滑回到破晓方位：跨日（t 1→0）阴影方向连续，不再一帧跳 30 米。
  const sx = t <= 0.72 ? lerp(-16, 14, t / 0.72) : lerp(14, -16, smoothstep01((t - 0.72) / 0.28));
  const nightSunBlend = smoothstep01((n - 0.75) / 0.2);
  if (!town.sunOff) town.sunOff = DEFAULT_SUN_OFF.clone();
  town.sunOff.set(lerp(sx, -10, nightSunBlend), 24, 13);
  if (app.bloom) app.bloom.strength = town.active ? 0.2 + n * 0.3 : app.bloom.strength;
}

export function updateAmbient(town, dt, time) {
  const r = town.rig;
  const indoor = town.zone === 'house';
  const calm = !!quiet?.matches;
  town.coast.visible = town.zone === 'town' || town.zone === 'home' || town.camMode === 'title';
  town.coast.position.x = town.zone === 'home' ? HOME.cx : 0;
  if (calm) town.waterU.time.value = 0;
  followSky(town, calm ? 0 : time);
  updateStreetWeather(town, calm);
  // 氛围动画
  for (const c of town.clouds) {
    c.visible = !indoor;
    if (indoor) continue;
    // 云跟着镜头所在的岛走
    c.userData.ox = c.userData.ox ?? c.position.x;
    c.userData.oz = c.userData.oz ?? c.position.z;
    if (!calm) c.userData.ox += c.userData.sp * dt;
    if (c.userData.ox > 100) c.userData.ox = -100;
    c.position.x = r.x + c.userData.ox;
    c.position.z = (town.zone === 'home' ? HOME.cz : 0) + c.userData.oz;
  }
  town.balloon.visible = !indoor && town.weather.rain < .1;
  if (town.balloon.visible && !calm) {
    town.balloon.position.set(-38 + Math.sin(time * 0.05) * 14, 15 + Math.sin(time * 0.4) * 0.8, -34 + Math.cos(time * 0.04) * 6);
    town.balloon.rotation.y = time * 0.1;
  }
  if (!calm) {
    town.boat.position.y = -0.72 + Math.sin(time * 1.2) * 0.07;
    town.boat.rotation.z = Math.sin(time * 0.9) * 0.05;
    town.boat.rotation.x = Math.cos(time * 0.75) * 0.032;
  }
  if (town.sunMotes) {
    const showMotes = !indoor && !calm && town.night < .7 && town.weather.cloud < .58;
    town.sunMotes.visible = showMotes;
    if (showMotes) {
      town.sunMotes.position.x = r.x;
      town.sunMotes.position.z = town.zone === 'home' ? HOME.cz : 0;
      const dayFade = clamp((0.7 - town.night) / 0.35);
      // 整体透明度不做同步脉动（全体浮尘一起明暗等于低频闪烁），只随昼夜淡入淡出。
      town.sunMotes.material.opacity = 0.36 * dayFade;
      const throttleMotes = S.settings.quality === 'low' || (app.mobile && app.quality !== 'high');
      const ud = town.sunMotes.userData;
      ud.moteAcc = (ud.moteAcc ?? 0.05) + dt;
      if (!throttleMotes || dt === 0 || ud.moteAcc >= 0.05) {
        if (throttleMotes) ud.moteAcc %= 0.05;
        else ud.moteAcc = 0;
        const attr = town.sunMotes.geometry.attributes.position, arr = attr.array, base = ud.base;
        for (let i = 0, n = base.length / 4; i < n; i++) {
          const b = i * 4, p = i * 3, ph = base[b + 3];
          arr[p] = base[b] + Math.sin(time * 0.45 + ph) * 0.45;
          arr[p + 1] = base[b + 1] + Math.sin(time * 0.7 + ph * 1.3) * 0.28;
          arr[p + 2] = base[b + 2] + Math.cos(time * 0.4 + ph) * 0.45;
        }
        attr.needsUpdate = true;
      }
    } else {
      town.sunMotes.material.opacity = 0;
    }
  }
  town.windmill.userData.blades.rotation.z = -time * 0.7;
  town.cafe.userData.spin.rotation.y = Math.sin(time * 0.6) * 0.3;
  const stChildren = town.cafe.userData.steam.children;
  for (let i = 0; i < stChildren.length; i++) {
    const m = stChildren[i];
    const u = (time * 0.4 + i / 3) % 1;
    m.position.y = u * 1.3;
    m.position.x = (i - 1) * 0.25 + Math.sin(time * 2 + i) * 0.1;
    m.scale.setScalar(0.5 + u * 0.9);
    m.material.opacity = 0.7 * (1 - u);
  }
  town.flower.userData.spin2.rotation.z = time * 0.3;
  town.tailor.userData.spin3.rotation.z = Math.sin(time * 0.8) * 0.25;
  if (town.dyeShop?.userData) {
    if (town.dyeShop.userData.spin3) town.dyeShop.userData.spin3.rotation.z = Math.sin(time * 0.9 + 1.2) * 0.26;
    if (town.dyeShop.userData.spool) town.dyeShop.userData.spool.rotation.y = time * 0.45;
    if (town.dyeShop.userData.cloth) town.dyeShop.userData.cloth.rotation.x = Math.sin(time * 1.8) * 0.07;
  }
  town.boutique.userData.bob.position.y = 7.3 + Math.sin(time * 1.6) * 0.12;
  town.boutique.userData.bob.rotation.y = Math.sin(time * 0.8) * 0.25;
  if (town.markers) {
    for (const m of town.markers) {
      m.position.y = m.userData.baseY + Math.sin(time * 2.4 + m.position.x) * 0.16;
      m.rotation.y = time * 1.6;
      m.visible = town.camMode === 'play' && !town.photoOn && !hidesDoorMarker(town, m);
    }
  }
  // 树冠摆动由 scenery.js 风场统一驱动；这里不再写第二份旋转，避免两套公式逐帧互相覆盖。
  town.seasons.update(dt, time);
  town.wildlife?.update(dt);
  const showBflies = !calm && town.night < .6 && town.weather.rain < .1 && town.seasons.current !== 'winter' && (town.zone === 'town' || town.zone === 'home' || town.camMode === 'title');
  for (const b of town.bflies) {
    b.g.visible = showBflies;
    if (!showBflies) continue;
    const a = time * b.sp + b.ph;
    b.g.position.set(b.cx + Math.cos(a) * b.rad, 0.8 + Math.sin(a * 2.3) * 0.35, b.cz + Math.sin(a * 1.3) * b.rad);
    b.g.rotation.y = -a + Math.PI / 2;
    const f = Math.sin(time * 18 + b.ph) * 0.9;
    b.l.rotation.z = f;
    b.r.rotation.z = -f;
  }
  if (town.ringT !== undefined) {
    town.ringT += dt;
    const u = clamp(town.ringT / 0.6);
    town.ring.material.opacity = town.moveTo ? 0.9 * (1 - u * 0.5) : Math.max(0, town.ring.material.opacity - dt * 3);
    town.ring.scale.setScalar(1 + Math.sin(town.ringT * 8) * 0.08);
  }
}
