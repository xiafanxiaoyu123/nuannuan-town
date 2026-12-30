// 道路沿用寻路表。砖缝在世界坐标连续，广场的嵌花直接铺在地面，均不增加碰撞体。
import { THREE, group, mat, mergeGeometries, mergeStatic, roundRectShape, cyl, slab, box, torus } from '../../core/kit.js';
import { PATHS, PLAZA } from './layout.js';

const TAU = Math.PI * 2;
const APRICOT = '#efbd7a', MILK = '#fff8df', ROSE = '#ee958c', MINT = '#7dbeb1';

export function buildPaving(addStatic) {
  const tops = [];
  for (const [x0, x1, z0, z1] of PATHS) {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    addStatic(slab(w + 0.36, d + 0.36, 0.84, 0.05, '#d6b291', x, -0.02, z, { bevel: 0.017, cast: false }));
    const tile = new THREE.ShapeGeometry(roundRectShape(w, d, Math.min(0.66, w / 2, d / 2)), 5);
    tile.rotateX(-Math.PI / 2).translate(x, 0.05, z);
    tops.push(tile);
  }
  const paving = new THREE.Mesh(mergeGeometries(tops, false), streetMaterial());
  for (const geo of tops) geo.dispose();
  paving.name = 'town-paving';
  paving.receiveShadow = true;
  addStatic(paving);
  addStatic(gardenSteps());
  addStatic(fishingPier());

  const rim = cyl(PLAZA.r + 0.24, PLAZA.r + 0.26, 0.055, '#d6b291', PLAZA.x, -0.015, PLAZA.z, { seg: 96, cast: false });
  addStatic(rim);
  const mosaic = plazaMosaic();
  mosaic.position.set(PLAZA.x, 0, PLAZA.z);
  addStatic(mosaic);
}

function fishingPier() {
  const deck = group();
  const wood = ['#d9ac7c', '#e3b88c', '#deb286', '#e8c095'];
  for (let i = 0; i < 12; i++) {
    const z = 19.38 + i * .646;
    deck.add(box(2.3, .15, .61, wood[i % 4], 6, -.086, z, { r: .032 }));
    for (const x of [5.18, 6.82]) deck.add(cyl(.039, .042, .017, '#967464', x, .059, z, { seg: 6, cast: false }));
  }
  const moorings = [20.5, 23.5, 26.6];
  for (const x of [4.9, 7.1]) {
    deck.add(box(.24, .23, 7.79, '#9b6950', x > 6 ? 6.81 : 5.19, -.29, 23, { r: .02 }));
    for (const z of moorings) {
      deck.add(cyl(.14, .17, 1.74, '#af7659', x, -.91, z, { seg: 10 }));
      deck.add(cyl(.165, .165, .12, '#428794', x, .56, z, { seg: 10 }));
      deck.add(cyl(.16, .16, .09, '#fff3d4', x, .68, z, { seg: 10 }));
    }
    for (let i = 1; i < moorings.length; i++) {
      const start = moorings[i - 1], end = moorings[i];
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x,.59,start), new THREE.Vector3(x,.03,(start + end) / 2), new THREE.Vector3(x,.59,end));
      deck.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, .031, 5), mat('#fff1cd')));
    }
  }
  const buoy = group(7.29, .3, 23.52);
  buoy.rotation.y = Math.PI / 2;
  buoy.add(torus(.33, .093, '#fff6e2'));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 - .27;
    buoy.add(new THREE.Mesh(new THREE.TorusGeometry(.33, .102, 7, 5, .54).rotateZ(a), mat('#ed6c55')));
  }
  deck.add(buoy);
  mergeStatic(deck, [], { bakeColors: true });
  deck.name = 'fishing-pier';
  return deck;
}

// 从小屋沿真实可通行的林间隙穿至咖啡街，两侧留足灯柱、树根和桌椅的净距。
function gardenSteps() {
  const groupStones = group();
  const stones = [
    [-18.43, -5.13], [-17.73, -5.34], [-16.99, -5.43], [-16.25, -5.74],
    [-15.52, -5.81], [-14.84, -6.11], [-14.1, -6.28], [-13.44, -6.68],
    [-12.72, -6.83], [-12.04, -7.16], [-11.4, -7.34], [-10.69, -7.63], [-10.07, -8.03],
  ];
  const palette = ['#fff0d4', '#f0cead', '#ffe1c3', '#f9dec6'];
  for (let i = 0; i < stones.length; i++) {
    const [x, z] = stones[i];
    const step = cyl(.35, .39, .06, palette[i % palette.length], x, -.016, z, { seg: 8, cast: false });
    step.scale.set(.85, 1, 1.07 + (i % 3) * .14);
    step.rotation.y = .21 + (i % 4) * .083;
    groupStones.add(step);
  }
  mergeStatic(groupStones, [], { bakeColors: true });
  groupStones.name = 'town-cafe-stepping-stones';
  return groupStones;
}

// 合并整条街的顶面，转弯和交叉处不换花纹。暗缝宽度受像素足迹约束，远看不闪烁。
function streetMaterial() {
  const stone = mat('#ffe8c5').clone();
  stone.userData.customShader = true;
  stone.customProgramCacheKey = () => 'nn-paving';
  stone.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPavingTile;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPavingTile = position.xz / vec2(0.83, 0.56);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPavingTile;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 uvTile = vPavingTile;
        uvTile.x += mod(floor(uvTile.y), 2.) * .5;
        vec2 block = floor(uvTile);
        vec2 tileSeed = fract(block * vec2(.1031, .1173));
        tileSeed += dot(tileSeed.yx, tileSeed + 11.73);
        float warm = fract(tileSeed.x * tileSeed.y);
        vec2 tile = (fract(uvTile) - .5) * vec2(.83, .56);
        vec2 q = abs(tile) - vec2(.345, .21);
        float edgeD = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .061;
        float aa = clamp(fwidth(vPavingTile.x) * .48 + fwidth(vPavingTile.y) * .21, .003, .14);
        float grout = smoothstep(-aa, aa, edgeD);
        float bevel = 1. - smoothstep(.0, .015 + aa, abs(edgeD + .018));
        vec3 body = mix(vec3(.93,.886,.87), vec3(1.03,1.10,1.19), warm);
        body += vec3(.08) * bevel * sign(tile.y - tile.x) * (1. - smoothstep(.032,.09,aa));
        diffuseColor.rgb *= mix(body, vec3(.78,.69,.65), grout);`);
  };
  return stone;
}

// 十二瓣花钟嵌花。分带索引网格统一收光，最多 0.078m，给接触影和脚下的寻路标留层级。
function plazaMosaic() {
  const xyz = [], rgb = [], indices = [];
  const paint = new THREE.Color();
  const vertex = (x, y, z) => {
    rgb.push(paint.r, paint.g, paint.b);
    xyz.push(x, y, z);
    return xyz.length / 3 - 1;
  };
  const ring = (inner, outer, sectors, color, y, gap = 0) => {
    for (let i = 0; i < sectors; i++) {
      const a = i * TAU / sectors + gap, b = (i + 1) * TAU / sectors - gap;
      paint.set(Array.isArray(color) ? color[i % color.length] : color);
      const start = vertex(inner * Math.cos(a), y, inner * Math.sin(a));
      vertex(inner * Math.cos(b), y, inner * Math.sin(b));
      vertex(outer * Math.cos(b), y, outer * Math.sin(b));
      vertex(outer * Math.cos(a), y, outer * Math.sin(a));
      if (inner > 0) indices.push(start, start + 1, start + 2);
      indices.push(start, start + 2, start + 3);
    }
  };
  const inlay = (angle, radius, w, h, tint, y, tilt = 0) => {
    const cos = Math.cos(angle + tilt), sin = Math.sin(angle + tilt);
    const x = radius * Math.cos(angle), z = radius * Math.sin(angle);
    paint.set(tint);
    const start = vertex(x - h * cos, y, z - h * sin);
    vertex(x - w * sin, y, z + w * cos);
    vertex(x + h * cos, y, z + h * sin);
    vertex(x + w * sin, y, z - w * cos);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  ring(0, PLAZA.r, 96, '#eacbad', .055);
  ring(5.62, PLAZA.r, 48, ['#fff0cf', '#ffe8c6', '#ffebcb'], .059, .0025);
  ring(5.48, 5.59, 96, MILK, .059);
  ring(5.15, 5.45, 96, ['#f3a6a5', '#f8b4a3'], .059, .002);
  ring(5.01, 5.12, 96, MILK, .059);
  ring(3.06, 4.97, 96, '#fff2db', .059);
  ring(2.72, 3.03, 48, ['#80c4bf', '#a9d8ca'], .059, .005);
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24;
    inlay(a, 5.3, .09, .096, MILK, .064);
    if (i % 2) {
      inlay(a, 3.78, .095, .32, APRICOT, .064);
      inlay(a, 4.39, .065, .088, ROSE, .064);
      continue;
    }
    inlay(a, 4.03, .46, .82, '#f7cca2', .063);
    inlay(a, 4.11, .37, .68, MILK, .066);
    inlay(a, 4.24, .25, .46, i % 6 ? '#f7b1a1' : ROSE, .07);
    inlay(a, 4.31, .095, .19, MILK, .074);
    for (const sign of [-1, 1]) inlay(a + sign * .102, 3.65, .13, .36, MINT, .068, sign * .63);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat('#ffffff', { vertexColors: true }));
  mesh.name = 'plaza-flower-clock';
  mesh.receiveShadow = true;
  return mesh;
}
