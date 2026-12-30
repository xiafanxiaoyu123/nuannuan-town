import { THREE, cyl, glow, group } from '../core/kit.js';
import { TAU, bake, board, fieldLamp, lifeRing, oval, rock, rod } from './coast-kit.js';
import { makeTideLife } from './coast-tide-life.js';

const STONE = ['#88aba9', '#7699a1', '#a3b5ae', '#8298a7', '#c6c5ac', '#87b3af'];
const REEDS = ['#438e80', '#62ac84', '#8bb474'];
const LEVELS = [.313, .479, .646];

export function makeCoastPool() {
  const bank = group(), root = group(), water = makeWater();
  root.name = 'coast-tidepool';
  addBasin(bank);
  addLighthouse(bank);
  root.add(bake(bank), water);

  let life, shadows, y = LEVELS[1];
  function inspect() {
    if (!life) {
      life = makeTideLife();
      life.root.userData.noMerge = true;
      shadows = shoalShadows(life.targets);
      root.add(life.root, shadows);
    }
    life.root.visible = shadows.visible = true;
  }
  function leave() {
    if (life) life.root.visible = shadows.visible = false;
  }
  function setWater(height, t, night) {
    y = water.position.y = height;
    const rise = height - LEVELS[0];
    water.scale.set(2.94 + .61 * rise, 1, 2.045 + .705 * rise);
    const uniforms = water.material.uniforms;
    uniforms.time.value = t;
    uniforms.night.value = night;
  }
  function idle(t, night, nearby) {
    setWater(.357 + .04 * Math.sin(.64 * t), t, night);
    if (!nearby) return leave();
    inspect();
    showLife(0, t, '', 0, false);
  }
  function frame({ level = 0, flash, dt = 1 / 30 }, { t, pulse, calm, night }) {
    const goal = LEVELS[level] ?? LEVELS[0];
    setWater(calm ? goal : THREE.MathUtils.damp(y, goal, 8, dt), t, night);
    showLife(level, t, flash, pulse, calm);
  }
  function showLife(level, t, flash, pulse, calm) {
    life.update(level, y, t, flash, pulse, calm);
    shadows.position.y = y + .012;
    for (const [i, s] of shadows.children.entries()) {
      const { pivot } = life.targets[i];
      s.visible = pivot.visible;
      s.position.x = pivot.position.x + pivot.children[0].position.x;
      s.position.z = pivot.position.z + pivot.children[0].position.z;
    }
  }
  idle(0, 0);
  return { root, inspect, leave, idle, frame, targets: () => life.targets };
}

function shoalShadows(targets) {
  const g = group(), plane = new THREE.CircleGeometry(1, 20);
  const sand = new THREE.MeshBasicMaterial({ color: '#165770', opacity: .34, transparent: true, depthWrite: false });
  for (let i = 0; i < targets.length; i++) {
    const shade = new THREE.Mesh(plane, sand);
    shade.rotation.x = -Math.PI * .5;
    shade.scale.set(.562, .373, 1);
    shade.renderOrder = 3;
    g.add(shade);
  }
  return g;
}

function addBasin(g) {
  // 实体池壁在水面外，水位上升后逐段淹没浅滩的石头、盐生植物与贝壳。
  for (const [rx, rz, h, color] of [
    [3.62, 2.62, .12, '#cda986'], [3.54, 2.58, .167, '#f3d6a7'],
    [3.1, 2.19, .184, '#e7cd91'], [2.7, 1.91, .194, '#9acfb8'], [2.23, 1.51, .203, '#65b8af'],
  ]) {
    const base = cyl(rx, rx + .07, h, color, 0, -.012, 0, { cast: false, receive: false, seg: 40 });
    base.scale.z = rz / rx;
    g.add(base);
  }
  for (let i = 0; i < 34; i++) {
    const a = i * TAU / 34, x = Math.cos(a), z = Math.sin(a), variation = Math.cos(a * 7 + .3);
    const h = .547 + .055 * variation - z * .094;
    const slab = rock(STONE[i % 6], x * 3.238, .26, z * 2.313, .459, h, .506);
    slab.rotation.set(.17 * variation, a, .263 * Math.cos(i * 4));
    g.add(slab);
    const pebble = rock(i % 3 ? '#e4c483' : '#fcf5d2', x * (2.63 + .1 * variation), .22, z * 1.824, .22, .128, .18);
    pebble.rotation.z = i;
    g.add(pebble);
    if (i % 4 !== 0) continue;
    addSeaGrass(g, x * 2.75, .253, z * 1.939, i);
    for (let j = 1; j <= 3; j++) {
      const b = a + .074 * j;
      g.add(oval('#fff5d6', 2.4 * Math.cos(b), .235, 1.694 * Math.sin(b), .066, .052, .112));
    }
  }
  for (const [x, z] of [[-2.84, .87], [-.42, -2.06], [2.23, -1.37], [1.039, 1.934]]) {
    addCoral(g, x, .28, z);
  }
}

function addSeaGrass(g, x, y, z, seed) {
  for (let i = -2; i <= 2; i++) {
    const reed = oval(REEDS[2 - Math.abs(i)], x + i * .079, y + .18, z, .076, .31 + .05 * Math.sin(i + seed), .097);
    reed.rotation.set(.27 * Math.sin(seed), 0, -.341 * i);
    g.add(reed);
  }
}

function addCoral(g, x, y, z) {
  const branch = group(x, y, z);
  for (let i = -1; i <= 1; i++) {
    const h = .421 - .13 * Math.abs(i);
    const bud = [i * .161, h, .016 * i];
    branch.add(rod('#ea855c', .052, [0, .04, 0], bud), rod('#ffad83', .054, bud, [i * .161, h + .164, 0]),
      oval('#ffe4b4', i * .161, h + .167, 0, .057, .062, .06));
  }
  branch.rotation.y = Math.sin(x + z);
  g.add(branch);
}

function addLighthouse(g) {
  const lamp = glow('#ffe088', '#ffc35f', .36, 1.58);
  const tower = group(-2.43, .382, -1.65);
  for (const [y, h, bottom, top, color] of [
    [0, .224, .622, .555, '#446b77'], [.21, .609, .449, .391, '#fff4d6'],
    [.812, .36, .39, .347, '#e36955'], [1.17, .49, .347, .289, '#fff1d5'],
    [1.65, .13, .465, .455, '#395968'], [1.78, .43, .277, .277, lamp],
    [2.21, .059, .407, .402, '#395968'], [2.269, .266, .403, .109, '#da5748'],
  ]) tower.add(cyl(top, bottom, h, color, 0, y, 0, { seg: 12, cast: false, receive: false }));
  for (let i = 0; i < 4; i++) {
    const x = Math.cos(i * TAU / 4) * .274, z = Math.sin(i * TAU / 4) * .274;
    tower.add(rod('#395968', .027, [x, 1.76, z], [x, 2.23, z]));
  }
  tower.add(oval('#eab762', 0, 2.558, 0, .099, .129, .099), board('#2f5761', 0, 1.435, .311, .14, .221, .043));
  const buoy = lifeRing(.222);
  buoy.position.set(0, .711, .427);
  tower.add(buoy);
  tower.rotation.y = .29;
  g.add(tower);
  for (const x of [-2.78, 2.78]) {
    g.add(rod('#99623e', .152, [x, .185, 1.386], [x, .921, 1.386]),
      rod('#efe6b0', .16, [x, .781, 1.386], [x, .889, 1.386]),
      fieldLamp(x, .859, 1.386, .162, lamp));
  }
}

function makeWater() {
  const surface = new THREE.CircleGeometry(1, 56);
  surface.rotateX(-Math.PI / 2);
  const film = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, night: { value: 0 } },
    vertexShader: `
      varying vec2 vPoint;
      void main() {
        vPoint = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float night, time;
      varying vec2 vPoint;
      void main() {
        vec2 p = vPoint * vec2(9., 6.);
        vec2 grid = sin(p + sin(p.yx * .79 + time * .68));
        float caustic = smoothstep(.932, 1., abs(grid.x * grid.y));
        float ripple = sin(dot(vPoint,vPoint) * 39. - time * 1.65 + grid.x * 2.);
        float edge = smoothstep(.735, 1., length(vPoint));
        float foam = smoothstep(.81, .99, ripple) * edge;
        vec3 color = mix(vec3(.009,.459,.501), vec3(.325,.899,.741), edge);
        color *= 1. - night * vec3(.74,.73,.50);
        color += (.06 * ripple + .48 * foam + .28 * caustic) * (1. - night * .55);
        gl_FragColor = vec4(max(color,vec3(0.)), .66 + .14 * foam);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(surface, film);
  mesh.name = 'coast-water';
  mesh.renderOrder = 2;
  return mesh;
}
