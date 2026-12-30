// 边沿水洼与短阵雨只在需要时创建，与寻路、室内布置和互动射线隔离。
import { THREE } from '../../core/kit.js';
import { seeded } from '../../core/util.js';

// 铺砖上的浅洼偏在路肩，中央留给行走和路标。冬季同一批低洼处会留雪。
const VERGES = [
  [-41.45, 3.21, 1.62, .59], [-36.63, 4.78, 2.34, .57], [-28.56, 3.35, 1.68, .84],
  [-23.3, 4.8, 2.62, .63], [-13.6, 3.21, 1.93, .57], [-8.05, 4.61, 1.28, .74],
  [-2.8, 3.22, 2.09, .69], [14.5, 4.57, 1.9, .72], [20.1, 3.21, 1.56, .56],
  [27.42, 4.81, 2.1, .57], [37.52, 3.35, 1.34, .77], [46.78, 4.72, 2.25, .65], [55.53, 3.24, 1.67, .6],
  [-37.46, -6.42, 2.14, .62], [-30.38, -5.23, 1.4, .76], [-24.6, -6.37, 1.45, .74],
  [-20.72, -4.3, .67, 1.82], [-19.4, .95, .78, 1.42], [-4.72, -8.65, 1.94, .74],
  [1.44, -10.05, 2.13, .59], [11.52, -8.73, 1.53, .86], [18.04, -10.02, 1.7, .65],
  [5.31, -5.18, .74, 1.73], [6.67, -2.84, .69, 1.24],
  [5.22, 11.72, .56, 2.22], [6.68, 15.91, .79, 1.44], [5.36, 18.26, .63, 1.34],
];

function puddles(town) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: {
      time: town.waterU.time, tint: town.skyU.top, horizon: town.skyU.bot, night: town.skyU.nightK,
      rain: { value: 0 }, wet: { value: 0 }, snow: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv, size;
      varying float seed;
      void main(){
        vUv = uv - .5;
        size = vec2(instanceMatrix[0].x,instanceMatrix[2].z);
        seed = instanceMatrix[3].x + instanceMatrix[3].z * .37;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv, size;
      varying float seed;
      uniform vec3 tint, horizon;
      uniform float time, night, rain, wet, snow;
      void main(){
        vec2 p = vUv;
        float wobble = sin(p.x * 14. + seed) * sin(p.y * 12. + seed * 1.4);
        vec2 q = size.x > size.y ? p : p.yx;
        float drift = sin(seed * .93);
        q.y += .061 * sin(q.x * 7. + seed);
        float depth = .31 - length(q * vec2(.83,1.) + vec2(.084 * drift,.0));
        float edgePool = .205 - length(q * vec2(.95,1.) - vec2(.23 * drift,.045));
        depth = max(depth,edgePool) + wobble * .045;
        float aa = clamp(fwidth(depth), .009, .14);
        float edge = smoothstep(-aa,aa,depth);
        float rim = 1. - smoothstep(.012,.077 + aa,depth);
        vec3 col;
        float alpha;
        if (snow > .5) {
          col = mix(vec3(.93,.98,1.), vec3(.25,.33,.59), night);
          col *= 1. - rim * .17 + wobble * .054;
          alpha = .91;
        } else {
          float phase = fract(time * 1.26 + seed * .87);
          float d = length((p - .09 * vec2(sin(seed),cos(seed))) * size);
          float ring = 1. - smoothstep(.009,.025 + aa,abs(d - phase * .32));
          float ripple = rain * ring * (1. - phase);
          col = mix(tint, horizon, smoothstep(-.22,.29,p.y + wobble * .077));
          col *= vec3(.44,.77,.94) * (.72 + rim * .36);
          col += (.58 * ripple + .12 * rim) * mix(vec3(1.),horizon,night);
          alpha = wet * (.54 + rim * .08 + ripple * .32);
        }
        gl_FragColor = vec4(col, edge * alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2), material, VERGES.length);
  const transform = new THREE.Matrix4();
  VERGES.forEach(([x, z, w, d], index) => mesh.setMatrixAt(index, transform.makeScale(w, 1, d).setPosition(x, .058, z)));
  mesh.name = 'weather-verges';
  return addOverlay(town, mesh);
}

const DROPS = 480;
function shower(town) {
  const rnd = seeded(768), vertices = new Float32Array(DROPS * 6);
  for (let i = 0; i < DROPS; i++) {
    const x = rnd() * 20, y = rnd() * 11, z = rnd() * 20;
    vertices.set([x, y, z, x, y + 12, z], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  // 线段两端共享下落相位，跨过底部时一同回到上方，不会有长线贯穿画面。
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { time: town.waterU.time, strength: { value: 0 }, center: { value: new THREE.Vector2() } },
    vertexShader: `
      uniform float time, strength;
      uniform vec2 center;
      varying float alpha;
      void main(){
        float tail = step(12., position.y);
        float y = mod(position.y - tail * 12. - time * (8. + fract(position.x) * 3.), 11.);
        vec2 base = mod(position.xz - center + 10., 20.) - 10.;
        vec3 p = vec3(base.x + center.x - y * .18, y, base.y + center.y) + vec3(-.077,.42,.012) * tail;
        alpha = (.52 - .39 * tail) * strength * (1. - smoothstep(8.,10.,length(base)));
        alpha *= smoothstep(.06,.38,y) * (1. - smoothstep(9.,11.,y));
        vec4 eye = modelViewMatrix * vec4(p,1.);
        alpha *= smoothstep(1.3,3.8,-eye.z);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying float alpha;
      void main(){
        gl_FragColor = vec4(.83,.96,1.,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const rain = new THREE.LineSegments(geo, material);
  rain.name = 'weather-shower';
  rain.frustumCulled = false;
  return addOverlay(town, rain);
}

function addOverlay(town, obj) {
  obj.userData.noMerge = obj.userData.renderGlobal = true;
  obj.raycast = () => {};
  town.scene.add(obj);
  return obj;
}

export function updateStreetWeather(town, calm) {
  const { rain, wet, snow } = town.weather;
  const outdoors = town.zone === 'town' || town.zone === 'home';
  const street = town.zone === 'town' && town.camMode !== 'title' && (snow || wet > .01);
  const falling = outdoors && !calm && rain > .01 && town.camMode === 'play' && (!town.cine || town.photoOn);
  if (street) {
    const patches = town.verges ??= puddles(town);
    const uniforms = patches.material.uniforms;
    uniforms.snow.value = snow;
    uniforms.wet.value = wet;
    uniforms.rain.value = calm ? 0 : rain;
  }
  if (falling) {
    const lines = town.drizzle ??= shower(town);
    const { center, strength } = lines.material.uniforms;
    center.value.set(town.rig.x, town.rig.z);
    const low = town.waterU.uLowDetail.value > .5;
    strength.value = rain * (low ? 1.42 : 1);
    lines.geometry.setDrawRange(0, 2 * (low ? 240 : DROPS));
  }
  if (town.verges) town.verges.visible = !!street;
  if (town.drizzle) town.drizzle.visible = falling;
}
