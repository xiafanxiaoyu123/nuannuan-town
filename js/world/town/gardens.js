// 街边花境优先，保留可通行的草坡。整座岛的花和草分别只用一个实例网格。
import { THREE, mat } from '../../core/kit.js';
import { seeded } from '../../core/util.js';
import { HOMES } from '../../data.js';
import { ISLAND, PLAZA, TOWN_HOUSE, inPostGarden, sdIsland } from './layout.js';

const TAU = Math.PI * 2;
const ROSE = ['#ee698c', '#ff97a6', '#ffb184', '#fff7e5'];
const HONEY = ['#eda264', '#ffcb66', '#ffe789', '#fff5d1'];
const LILAC = ['#9ea2ed', '#b6a2ec', '#eed2ff', '#fff7f4'];
const BLUE = ['#79badf', '#a5d9ff', '#e2e0ff', '#fffcec'];

// 门前空出中段，沿每家店的招牌色串联各段街道。
const BEDS = [
  [-26.9, -4.12, -22, -4.12, ROSE], [-21.8, -3.87, -21.8, -.9, ROSE],
  [-18.3, -3.96, -18.3, -1.7, HONEY], [-17.6, -6.87, -15.1, -7.45, ROSE],
  [-22.55, -7.02, -21.48, -7.02, ROSE], [-18.45, -6.8, -16.8, -6.8, ROSE],
  [-26.4, 2.41, -23.8, 2.41, LILAC], [-19.95, 5.66, -16.2, 5.66, BLUE],
  [-12, -9.24, -13.76, -9.44, HONEY], [-8.25, -7.48, -3.28, -7.56, ROSE],
  [-1, -7.53, 2.56, -7.53, HONEY], [9.46, -7.48, 13.24, -7.48, LILAC],
  [7.68, -5.81, 7.68, -3.39, ROSE], [4.31, -4.8, 4.31, -3.32, HONEY],
  [16.87, 2.4, 20.2, 2.4, LILAC], [23.83, 2.34, 26.37, 2.34, LILAC],
  [4.3, 13.93, 4.3, 17.62, BLUE], [7.74, 14.63, 7.74, 17, HONEY],
  [30.5, 2.32, 34.86, 2.32, BLUE], [38.38, 2.36, 41.8, 2.36, LILAC],
  [47.28, 2.4, 52.56, 2.4, HONEY], [57.05, 2.4, 61.34, 2.4, HONEY],
];

// 摊台和橱窗在花境铺好之后才出现。保留实例索引和栽种高度，换档或撤展原位恢复。
export function reserveMeadow(town, x, z, width, depth) {
  const beds = [];
  for (const name of ['meadow-grass', 'meadow-daisies']) {
    const batch = town.scene.getObjectByName(name);
    if (!batch?.isInstancedMesh) continue;
    const instances = [], matrix = new THREE.Matrix4();
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, matrix);
      const a = matrix.elements;
      if (Math.abs(a[12] - x) <= width / 2 && Math.abs(a[14] - z) <= depth / 2) {
        const tucked = matrix.clone();
        tucked.elements[13] -= 2;
        instances.push({ index: i, matrix: matrix.clone(), tucked });
      }
    }
    if (instances.length) beds.push({ batch, instances });
  }
  let covered = false;
  return occupied => {
    if (covered === occupied) return;
    covered = occupied;
    for (const { batch, instances } of beds) {
      for (const { index, matrix, tucked } of instances) batch.setMatrixAt(index, covered ? tucked : matrix);
      batch.instanceMatrix.needsUpdate = true;
    }
  };
}

export function plantMeadows(town) {
  const low = town.seasons.isMobile, random = seeded(20261220);
  const material = mat('#ffffff', { vertexColors: true, side: THREE.DoubleSide });
  const tufts = new THREE.InstancedMesh(blades(low), material, low ? 990 : 1580);
  const flowers = new THREE.InstancedMesh(daisy(low), material.clone(), low ? 760 : 1240);
  tufts.name = 'meadow-grass';
  flowers.name = 'meadow-daisies';
  const d = new THREE.Object3D(), paint = new THREE.Color();
  tufts.count = flowers.count = 0;
  const plant = (batch, x, z, size, tint) => {
    if (batch.count >= batch.instanceMatrix.count) return;
    d.position.set(x, 0, z);
    d.rotation.set(0, random() * TAU, 0);
    d.scale.set(size, size * (.8 + random() * .35), size);
    d.updateMatrix();
    if (tint) batch.setColorAt(batch.count, paint.set(tint));
    batch.setMatrixAt(batch.count++, d.matrix);
  };
  const blossom = (x, z, palette, size) => {
    if (town.onPath(x, z, .28) || town.blocked(x, z, .07) || inPostGarden(x, z, .45)) return;
    if (Math.abs(x - TOWN_HOUSE.x) < 4.2 && Math.abs(z - TOWN_HOUSE.z) < 2.46) return;
    const s = size * (.77 + random() * .39);
    plant(flowers, x, z, s, palette[Math.floor(random() * palette.length)]);
    plant(tufts, x, z, s * 1.08);
  };
  plantBorders(blossom, random, low);
  for (const tree of town.trees) {
    const palette = tree.m.userData.seasonalPlant === 'sakura' ? ROSE : HONEY;
    const phase = random() * TAU;
    for (let i = 0; i < (low ? 3 : 5); i++) {
      const a = phase + i * .46, r = .72 + random() * .32;
      blossom(tree.x + Math.sin(a) * r, tree.z + Math.cos(a) * r, palette, .88);
    }
  }
  for (let i = 0; i < 3400 && tufts.count < tufts.instanceMatrix.count; i++) {
    const x = (random() - .5) * (ISLAND.w - 2), z = (random() - .5) * (ISLAND.d - 2);
    if (sdIsland(x, z) > -1.2 || town.onPath(x, z, .5) || town.blocked(x, z, .35) || inPostGarden(x, z, .8)) continue;
    if (Math.abs(x - TOWN_HOUSE.x) < 4.7 && Math.abs(z - TOWN_HOUSE.z) < 3.4) continue;
    if (x > -19 && x < -9 && Math.abs(z + 5.27 + (x + 19) * .29) < .74) continue;
    const palette = random() < .5 ? BLUE : ROSE;
    if (random() < .25) blossom(x + .16, z - .1, palette, .81);
    plant(tufts, x, z, .64 + random() * .65);
  }
  tufts.receiveShadow = flowers.receiveShadow = true;
  town.scene.add(tufts, flowers);
  town.seasons.registerGround(tufts, { vegetation: true });
  town.seasons.registerFlowers(flowers);
  return { tufts, flowers, material };
}

function plantBorders(blossom, random, low) {
  const line = (x1, z1, x2, z2, palette) => {
    const steps = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / (low ? .34 : .24));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      blossom(x1 + (x2 - x1) * u + (random() - .5) * .32,
        z1 + (z2 - z1) * u + (random() - .5) * .35, palette, .87 + .3 * Math.sin(u * Math.PI));
    }
  };
  for (const bed of BEDS) line(...bed);
  for (const h of Object.values(HOMES)) line(h.x + .19, h.z + 2.1, h.x + 1.96, h.z + 2.1, LILAC);
  // 四片弧形花圃之间留出十字路口，避开长椅、路灯和活动摊位。
  const palette = [ROSE, HONEY, BLUE, LILAC];
  const steps = low ? 22 : 36;
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < steps; i++) {
      const a = (k + .15 + i / steps * .71) * Math.PI / 2;
      const radius = PLAZA.r + .59 + (i % 2) * .34 + random() * .15;
      const x = PLAZA.x + Math.cos(a) * radius, z = PLAZA.z + Math.sin(a) * radius;
      if (x > 7.58 && x < 9.65 && z > 10.32) continue;
      if (x < -1 && z > .28 && z < 1.98) continue;
      blossom(x, z, palette[k], 1.09);
    }
  }
}

function plantGeometry(xyz, colors, indices) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function blades(low) {
  const xyz = [], colors = [], indices = [];
  const n = low ? 4 : 6;
  for (let i = 0; i < n; i++) {
    const angle = i * TAU / n, dx = Math.cos(angle), dz = Math.sin(angle);
    const reach = .06 + (i % 3) * .075, height = .29 - (i % 3) * .061;
    const x = dx * .04, z = dz * .04;
    xyz.push(x + dz * .065, -.006, z - dx * .065, x - dz * .065, -.006, z + dx * .065, dx * reach, height, dz * reach);
    colors.push(.43,.62,.53, .65,.8,.67, 1.82,1.38,.98);
    indices.push(i * 3, i * 3 + 1, i * 3 + 2);
  }
  return plantGeometry(xyz, colors, indices);
}

// 花茎与花蕊共用顶点色，只有花瓣乘上逐株颜色。整株从地面一起随风摆动。
function daisy(low) {
  const xyz = [], colors = [], indices = [], petals = [];
  const vertex = (x, y, z, r, g, b, petal = 0) => {
    xyz.push(x, y, z); colors.push(r, g, b); petals.push(petal);
    return petals.length - 1;
  };
  const height = .34, n = low ? 5 : 6;
  for (let axis = 0; axis < 2; axis++) {
    const w = .017, x = axis ? w : 0, z = axis ? 0 : w;
    const start = vertex(-x, 0, -z, .09,.24,.08);
    vertex(x, 0, z, .09,.24,.08);
    vertex(x, height, z, .23,.52,.14);
    vertex(-x, height, -z, .23,.52,.14);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const center = vertex(0, height + .058, 0, 1,.76,.04);
  for (let i = 0; i < n; i++) {
    const a = i * TAU / n;
    vertex(Math.cos(a) * .053, height + .014, Math.sin(a) * .053, .94,.48,.05);
    indices.push(center, center + 1 + ((i + 1) % n), center + 1 + i);
  }
  for (let i = 0; i < n; i++) {
    const a = i * TAU / n, x = Math.cos(a), z = Math.sin(a);
    const y = height + .054 + (i % 2) * .024;
    const start = vertex(0, height, 0, .83,.58,.54, 1);
    vertex(.11 * x + .072 * z, y, .11 * z - .072 * x, 1,1,1, 1);
    vertex(.174 * x, y + .01, .174 * z, 1.14,1.08,1.08, 1);
    vertex(.11 * x - .072 * z, y, .11 * z + .072 * x, 1,1,1, 1);
    indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
  }
  const geo = plantGeometry(xyz, colors, indices);
  geo.setAttribute('nnPetal', new THREE.Float32BufferAttribute(petals, 1));
  return geo;
}
