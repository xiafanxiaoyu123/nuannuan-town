// 一张环绕天穹的低分辨率噪声图同时保存山脊与云层，避免在每个屏幕像素上合成多层噪声。
import { THREE } from '../../core/kit.js';
import { clamp, seeded } from '../../core/util.js';

const TAU = Math.PI * 2;
const GOLD = new THREE.Color('#ffe2a4'), PEARL = new THREE.Color('#effaff');
const SKY_FRAGMENT = `
  uniform vec3 top, bot, sunDir, sunCol, moonDir;
  uniform float nightK, cloud, rainbow;
  uniform sampler2D hills;
  varying vec3 vP;
  varying float vAz;
  vec3 afterRain(vec3 d, vec3 col) {
    if (rainbow < .001 || d.z <= 0.) return col;
    float r = length(d.xy + vec2(0., .18));
    float x = (r - .404) / .051;
    float opacity = smoothstep(-.26,.2,x) * (1. - smoothstep(.86,1.22,x));
    vec3 band = .56 + .42 * cos((1. - x) * 5. + vec3(0., -2.07, -4.15));
    return mix(col, band, opacity * rainbow * .56 * smoothstep(.01,.11,d.y));
  }
  void main() {
    vec3 d = normalize(vP);
    float h = d.y;
    vec3 col = mix(bot, top, smoothstep(-.05, .48, h));
    if (h > -.02) {
      vec4 horizon = texture2D(hills, vec2(vAz, h * 1.75));
      float mu = max(dot(d, sunDir), 0.);
      float day = (1. - smoothstep(.39, .84, nightK)) * (1. - cloud * .91);
      float shine = pow(mu, 11.) * .24 + pow(mu, 72.) * .35;
      col += sunCol * shine * day;
      float moon = max(dot(d, moonDir), 0.);
      col += vec3(.48,.71,1.) * pow(moon, 88.) * (.43 * smoothstep(.42,.96,nightK)) * (1. - cloud);
      float veil = smoothstep(.46 - .17 * cloud, .62, horizon.b) * smoothstep(.038,.14,h)
        * (1. - smoothstep(.39,.56,h));
      vec3 cotton = mix(mix(bot, sunCol, .35), top, cloud * .42);
      col = mix(col, cotton + vec3(.25, .19, .12) * day, veil * (.48 + .36 * cloud));
      col = mix(col, vec3(1.65,1.34,.87), smoothstep(.99865, .99888, mu) * day);
      col = afterRain(d, col);
      float ridge = 1. - smoothstep(-.001, .0025, h - horizon.r * .135);
      float shore = 1. - smoothstep(-.001, .0025, h - horizon.g * .087);
      float fog = (.81 - .38 * cloud) * smoothstep(-.012,.012,h);
      vec3 farCol = mix(bot, top, .48) * vec3(.83,.87,.98);
      vec3 nearCol = mix(bot, top, .63) * vec3(.59,.79,.88);
      col = mix(col, farCol, ridge * fog);
      col = mix(col, nearCol, shore * fog);
    }
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function landscapeTexture() {
  const w = 512, h = 64, pixels = new Uint8Array(w * h * 4);
  const rnd = seeded(889), noise = Float32Array.from({ length: w * h }, rnd);
  const lattice = (x, y) => noise[(y % h) * w + x % w];
  function wave(x, y, step) {
    const left = x - x % step, right = left + step;
    const bottom = y - y % step, top = bottom + step;
    const u = smoothFade(x % step / step), v = smoothFade(y % step / step);
    return (lattice(left, bottom) * (1 - u) + lattice(right, bottom) * u) * (1 - v)
      + (lattice(left, top) * (1 - u) + lattice(right, top) * u) * v;
  }
  for (let x = 0; x < w; x++) {
    const far = .61 * wave(x, 0, 32) + .28 * wave(x, 0, 8) + .11 * wave(x, 0, 2);
    const near = .69 * wave(x, 32, 16) + .24 * wave(x, 32, 4) + .07 * lattice(x, 32);
    for (let y = 0; y < h; y++) {
      const i = (y * w + x) * 4;
      pixels[i] = Math.max(0, far - .12) * 255;
      pixels[i + 1] = Math.max(0, near - .13) * 255;
      pixels[i + 2] = (wave(x, y, 16) * .54 + wave(x, y, 8) * .3 + wave(x, y, 2) * .16) * 255;
      pixels[i + 3] = lattice(x, y) * 255;
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

function starlight() {
  const count = 300, pos = new Float32Array(count * 3), rnd = seeded(99);
  for (let i = 0; i < count; i++) {
    const a = rnd() * TAU, e = .11 + Math.pow(rnd(), 1.35) * 1.27;
    pos[i * 3] = Math.cos(a) * Math.cos(e) * 300;
    pos[i * 3 + 1] = Math.sin(e) * 300;
    pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 300;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xfff2d7, size: 2.1, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

export function buildSky(town) {
  const uniforms = town.skyU = {
    top: { value: new THREE.Color('#79c2ff') }, bot: { value: new THREE.Color('#dff3ff') },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, 1, 0) },
    sunCol: { value: new THREE.Color('#fff4e0') }, hills: { value: landscapeTexture() },
    nightK: { value: 0 }, cloud: { value: 0 }, rainbow: { value: 0 },
  };
  town.sky = new THREE.Mesh(new THREE.SphereGeometry(320, 40, 24), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vP; varying float vAz;
      void main(){ vP = position; vAz = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: SKY_FRAGMENT,
  }));
  // 先画岛屿。日常俯视时地形已经写入深度，被遮住的大部分天空不必再着色。
  town.sky.renderOrder = 8;
  town.scene.fog = new THREE.Fog(0xdff3ff, 80, 260);
  town.stars = starlight();
  town.moon = new THREE.Mesh(new THREE.SphereGeometry(10, 28, 16), new THREE.MeshBasicMaterial({
    color: 0xfff4d5, fog: false, transparent: true, opacity: 0, depthWrite: false,
  }));
  town.stars.visible = town.moon.visible = false;
  town.scene.add(town.sky, town.stars, town.moon);
}

function direction(out, bearing, elevation) {
  const span = Math.cos(elevation);
  out.set(span * Math.sin(bearing), Math.sin(elevation), span * Math.cos(bearing));
}

export function updateOrbits(town, t) {
  const sky = town.skyU, sea = town.waterU, n = town.night, cloud = town.weather.cloud;
  // 太阳在深夜隐去时回到东方，镇历跨日时方位保持连续。
  const day = t > .81 ? 0 : clamp(t / .72), night = clamp((t - .68) / .34);
  const sun = -1.08 + day * 2.17, moon = -1.38 + night * 2.76;
  direction(sky.sunDir.value, sun, .045 + Math.sin(day * Math.PI) * .43);
  direction(sky.moonDir.value, moon, .05 + Math.sin(night * Math.PI) * .17);
  sky.sunCol.value.copy(town.sun.color);
  sky.nightK.value = n;
  sky.cloud.value = cloud;
  sky.rainbow.value = town.weather.rainbow;
  const light = n < .6 ? sun : moon;
  sea.lightDir.value.set(Math.sin(light), Math.cos(light));
  sea.lightCol.value.copy(n < .6 ? GOLD : PEARL);
  sea.lightCol.value.multiplyScalar((1 - cloud * .93) * smoothFade(Math.abs(n - .6) * 4));
  town.stars.material.opacity = clamp((n - .5) * 2) * (1 - cloud);
  town.moon.material.opacity = clamp((n - .5) * 2.2) * (1 - cloud * .96);
  town.stars.visible = town.stars.material.opacity > .01;
  town.moon.visible = town.moon.material.opacity > .01;
}

function smoothFade(k) {
  const u = clamp(k);
  return u * u * (3 - 2 * u);
}

export function followSky(town, time) {
  // 镜头可能在几百米外的另一座岛，也可能刚被相机的取景逻辑接管。
  if (town.moon.visible) town.moon.position.copy(town.camera.position).addScaledVector(town.skyU.moonDir.value, 270);
  if (town.stars.visible) town.stars.material.size = 2 + Math.sin(time * 2.4) * .18;
}
