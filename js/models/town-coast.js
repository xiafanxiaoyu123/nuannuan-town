// 对岸实景全部在可行走水域以外。每组礁石烘成一批，按主相机视锥剔除。
import { THREE, cyl, group, mat, mergeStatic } from '../core/kit.js';

const FOAM = '#ceeae4', SHALE = '#718495', SAND = '#dcbd9d', GRASS = '#80ba90';
const PINE = '#457b78', SEA = '#6caa9a';
const STONE = new THREE.DodecahedronGeometry(1);

function boulder(g, x, y, z, size, color, height = 1) {
  const stone = new THREE.Mesh(STONE, mat(color));
  stone.position.set(x, y, z);
  stone.rotation.set(.32, x * .9 + z, -.21);
  stone.scale.set(size * 1.16, size * height, size);
  g.add(stone);
}

function layer(g, x, y, z, width, depth, height, taper, color, twist = 0, sides = 8) {
  const piece = cyl(taper, 1, height, color, x, y, z, { seg: sides, distant: true, cast: false, receive: false });
  piece.scale.set(width, 1, depth);
  piece.rotation.y = twist;
  g.add(piece);
}

function conifer(g, x, y, z, h) {
  layer(g, x, y, z, h * .12, h * .12, h * .36, .74, SHALE, 0, 5);
  layer(g, x, y + h * .17, z, h * .43, h * .39, h * .56, .18, PINE, .2, 6);
  layer(g, x, y + h * .48, z, h * .32, h * .3, h * .54, .04, SEA, 0, 6);
}

function shelf(g, x, z, w, d, h, angle) {
  layer(g, x, -.87, z, w + .9, d + .7, .23, 1, FOAM, angle, 11);
  layer(g, x, -.78, z, w, d, h + .78, .78, SHALE, angle, 9);
  layer(g, x, h * .7, z, w * .88, d * .9, h * .3, .86, SAND, angle, 9);
  layer(g, x, h - .03, z, w * .76, d * .77, .54, .91, GRASS, angle, 9);
  const sx = Math.sin(angle), cz = Math.cos(angle);
  for (const [u, v, size] of [[-.74,-.38,1.4], [-.36,-.79,1.94], [-.16,-.86,1.1], [.31,.77,1.34], [.65,.58,1.25], [.81,.28,1.72]]) {
    boulder(g, x + u * w * cz + v * d * sx, -.45, z - u * w * sx + v * d * cz,
      size * d / 6, u > 0 ? '#82909d' : '#8d9aa0', 1.14);
  }
}

function lighthouse(g) {
  shelf(g, 0, 0, 9.4, 6.4, 1.7, -.4);
  shelf(g, -8, 4.8, 4.8, 2.8, .26, -.6);
  conifer(g, -3.8, 2.08, .3, 4.2);
  conifer(g, -2.8, 2.08, 2.8, 3.1);
  conifer(g, 4.8, 2.04, 1.5, 3.4);
  conifer(g, -7.2, .74, 4.6, 1.7);
  boulder(g, 2.1, 2.26, -2.1, .9, '#5ba488');
  boulder(g, 3.4, 2.2, -2.2, .65, '#a4bd6e');
  const stripe = '#dd6159', cream = '#fff0d0', ink = '#425b69';
  const lamp = mat('#fffcc4', { emissive: '#ffe88d', ei: .72 });
  layer(g, 1, 2, -.6, 1.42, 1.42, 2.65, .86, cream);
  layer(g, 1, 4.65, -.6, 1.24, 1.24, 1.6, .9, stripe);
  layer(g, 1, 6.25, -.6, 1.12, 1.12, 1.82, .87, cream);
  layer(g, 1, 8.07, -.6, 1.4, 1.4, .4, 1, ink);
  layer(g, 1, 8.47, -.6, .86, .86, 1.4, 1, lamp);
  layer(g, 1, 9.87, -.6, 1.42, 1.42, 1.2, .24, stripe);
  layer(g, 1, 11.07, -.6, .13, .13, .9, .66, ink, 0, 5);
}

function arch(g) {
  for (const side of [-1, 1]) {
    const z = side * 4.4;
    layer(g, 0, -.91, z, 3.6, 3.6, .25, 1, FOAM, .25);
    layer(g, 0, -.75, z, 3.15, 3, 3.85, .74, SHALE, .25);
    layer(g, 0, 2.8, z, 2.26, 2.26, 2, 1.31, '#a4a7a0', .25);
    layer(g, 0, 4.66, z, 2.88, 2.7, side > 0 ? 2.1 : 3.6, .55, SAND, .25);
    boulder(g, -.96, 4.38, z, 2.46, '#a5aca9', 1.22);
    boulder(g, -1.36, 5.92, z + .38, side > 0 ? 1.62 : 2.16, '#bcb5a7');
    boulder(g, -2.56, -.12, z + side, 1.65, '#8e9fa4');
    boulder(g, -1.46, -.4, z + side * 3.3, 1.52, '#94a7ad');
  }
  layer(g, 0, 4.22, 0, 1.73, 4.7, 1.68, .77, '#b2aea3');
  layer(g, 0, 5.86, 0, 1.42, 4.31, .58, .8, GRASS);
  boulder(g, -.6, 6.25, -.7, 1.2, '#71b292', .64);
  boulder(g, -.7, 6.24, .5, .96, '#88bf8b', .62);
  layer(g, 4, -.8, 12.1, 2.24, 2.7, 4, .44, SHALE, .4);
  layer(g, 4, 3.19, 12.1, 1.1, 1.26, .64, .6, GRASS, .4);
}

function grove(g) {
  shelf(g, 0, 0, 12.5, 6.2, 2.15, .23);
  shelf(g, 10.6, -1, 5.6, 4.1, .61, .12);
  conifer(g, -6.2, 2.57, .4, 3.46);
  conifer(g, -3.24, 2.57, -.5, 5.76);
  conifer(g, .66, 2.57, 1.4, 3.68);
  conifer(g, 3.45, 2.57, 0, 4.68);
  conifer(g, 10.86, 1.04, -.4, 3.74);
  boulder(g, -6.58, 3.04, -1.01, 1.86, '#6da987');
  boulder(g, -4.62, 2.9, -.98, 1.29, '#a1b873');
  boulder(g, 6.54, 3.03, .47, 2.32, '#65ab90');
  boulder(g, 8.51, 2.07, .29, 1.55, '#80b87c');
}

export function buildDistantCoast() {
  const coast = group();
  coast.name = 'far-coast';
  coast.userData.noMerge = coast.userData.renderGlobal = true;
  function rock(name, build, x, z, rotation) {
    const g = group(x, 0, z);
    g.name = name;
    g.rotation.y = rotation;
    build(g);
    mergeStatic(g, [], { bakeColors: true });
    g.traverse(o => { if (o.isMesh) o.raycast = () => {}; });
    coast.add(g);
    return g;
  }
  rock('headland-light', lighthouse, 69, 75, .4);
  rock('sea-window', arch, 112, 4, -.28);
  const west = rock('west-pines', grove, -106, 8, 1.38);
  const north = west.clone();
  north.name = 'north-pines';
  north.position.set(-26, 0, -86);
  north.rotation.y = -.32;
  north.scale.set(1.35, 1.2, 1);
  north.traverse(o => { if (o.isMesh) o.raycast = () => {}; });
  coast.add(north);
  return coast;
}
