import { THREE, box, cbox, cyl, slab, group, glow, textPlane, disposeSceneResources, mergeStatic } from '../core/kit.js';
import { gameDayNo, gameDate } from '../core/gametime.js';
import { seasonForMonth } from '../world/seasons.js';
import { icon } from '../core/icon-renderer.js';
import { DECOR_BUILD, treeSakura } from '../models/props.js';
import { board, lifeRing, oval, rod } from '../models/coast-kit.js';
import { COMMUNITY_PROJECTS } from '../shared/community-projects.js';
import { community, communitySlices } from './community-ledger.js';

const blossoms = ['#ff92af', '#f7c358', '#e1aaef', '#ffffff'];
const seasons = { spring: '#ff95ba', summer: '#8bbae8', autumn: '#f0ae49', winter: '#fffafa' };
const detail = { cast: false, r: .025 };

function sign(name, ink) {
  const g = group();
  g.add(box(.1, 1, .1, '#a47750', 0, 0, 0), cbox(1.34, .59, .14, '#b57f51', 0, 1, 0, { r: .08 }),
    cbox(1.28, .51, .07, '#fff6df', 0, 1, .068, { r: .07 }));
  const label = textPlane(name, { color: ink, height: .21, size: 48 });
  label.position.set(0, 1, .11);
  g.add(label);
  return g;
}

function flower(x, y, z, color) {
  const g = group(x, y, z);
  g.add(cyl(.028, .022, .26, '#51885a', 0, 0, 0, { seg: 6, cast: false }));
  for (let j = 0; j < 5; j++) {
    const a = Math.PI * 2 * j / 5;
    g.add(cbox(.14, .1, .17, color, Math.sin(a) * .12, .27 + Math.cos(a) * .08, -Math.cos(a) * .085, { r: .05, cast: false }));
  }
  g.add(cbox(.12, .1, .12, '#f9ca55', 0, .31, .035, detail));
  return g;
}

function garden(g, phase) {
  g.add(slab(3.7, 2.65, .32, .08, '#ebcfa7', 0, -.05, 0, { cast: false, bevel: .015 }));
  for (const x of [-1.21, 1.21]) {
    g.add(box(1.06, .32, 1.02, '#bd8359', x, .04, -.65, { r: .07 }),
      box(1.12, .09, 1.05, '#fbcb91', x, .32, -.65, detail),
      box(1, .035, .93, '#78533f', x, .408, -.65, detail));
    if (phase < 2) continue;
    for (let i = 0; i < 4; i++) g.add(flower(x + (i % 2 ? .24 : -.24), .44, -.65 + (i > 1 ? .22 : -.22), blossoms[i]));
  }
  if (phase >= 2) {
    const tree = treeSakura(.62);
    tree.position.set(-1.2, .41, -.67);
    tree.userData.communityTree = true;
    g.add(tree);
  }
  if (phase === 3) {
    const chair = DECOR_BUILD.bench();
    chair.scale.setScalar(.81);
    chair.position.set(-.08, .04, .04);
    g.add(chair);
  }
}

function platform(g, phase) {
  g.add(slab(3.7, 2.65, .2, .16, '#d59863', 0, -.03, 0, { cast: false, bevel: .018 }));
  for (let i = -4; i <= 4; i++) g.add(box(.385, .04, 2.55, i % 2 ? '#ebbd8b' : '#e9b884', i * .4, .13, 0, detail));
  if (phase < 2) return;
  for (const x of [-1.54, 1.54]) {
    g.add(box(.15, 2.24, .15, '#bd875c', x, .16, -.97, detail),
      box(.23, .32, .24, '#7a9aaa', x, .16, -.97, detail),
      cbox(.11, .74, .1, '#f7cc91', x, 2.05, -.68, { ...detail, rx: .92 }));
  }
  const roof = cbox(3.69, .14, 1.65, '#83b8c8', 0, 2.4, -.38, { r: .045, rx: .095 });
  roof.userData.seasonalRoof = true;
  g.add(roof);
  for (let i = -4; i <= 4; i++) {
    const color = i % 2 ? '#ffefcf' : '#82bdce';
    g.add(cbox(.4, .23, .08, color, i * .4, 2.23, .42, { r: .04 }));
    if (i % 2) g.add(cbox(.4, .038, 1.61, color, i * .4, 2.48, -.38, { ...detail, rx: .095 }));
  }
  if (phase < 3) return;
  const chair = DECOR_BUILD.bench();
  chair.scale.setScalar(.8); chair.position.set(0, .17, -.4);
  g.add(chair, box(.05, .8, .05, '#fff5d8', -1.55, 2.46, -.92, detail),
    cbox(.5, .19, .06, '#dd744f', -1.34, 3.12, -.92, detail));
}

function worksite(g, p) {
  const nursery = p.id === 'garden';
  const label = sign(p.name, nursery ? '#366551' : '#385a79');
  label.position.z = -.65;
  g.add(label);
  for (const x of [-1.32, 1.32]) {
    g.add(board('#d19c70', x, .23, -.65, .46, .46, .48),
      board('#efc78d', x, .41, -.65, .51, .07, .52), board('#ffeaad', x, .24, -.65, .09, .47, .5));
  }
  // 只运来材料和少量样苗。花圃、平台和栏杆仍从实际完成对应阶段才开始搭建。
  if (nursery) {
    for (const x of [-1.28, 1.28]) {
      g.add(board('#b2794f', x, .12, .38, .94, .23, .54), board('#f1be85', x, .24, .38, 1, .07, .59));
      for (const dir of [-1, 1]) {
        const px = x + dir * .2;
        g.add(cyl(.165, .112, .25, '#c96945', px, .275, .38, { cast: false, seg: 8 }),
          cyl(.147, .147, .018, '#794f3f', px, .52, .38, { cast: false, seg: 8 }));
        const leaf = oval('#6fa473', px + dir * .08, .64, .38, .105, .185, .089);
        leaf.rotation.z = -.64 * dir;
        g.add(leaf, flower(px, .53, .38, dir === 1 ? blossoms[0] : blossoms[1]));
      }
    }
    return;
  }
  for (let i = 0; i < 4; i++) {
    const plank = board(i % 2 ? '#dea273' : '#f3cc9b', -.52, .07 + i * .115, .48, 2.25, .109, .34);
    plank.rotation.y = i % 2 ? -.04 : .04;
    g.add(plank);
  }
  for (const x of [-1.16, .12]) g.add(board('#547d87', x, .235, .48, .1, .474, .455));
  g.add(rod('#955e42', .115, [1.24, 0, .4], [1.24, 1.22, .4]),
    rod('#468892', .12, [1.24, .99, .4], [1.24, 1.17, .4]));
  const ring = lifeRing(.34);
  ring.position.set(1.22, .63, .55);
  g.add(ring);
}

function model(p) {
  const g = group();
  g.name = 'community-' + p.id;
  g.userData.community = { id: p.id, phase: p.phase };
  if (p.phase === 0) worksite(g, p);
  else {
    if (p.id === 'garden') garden(g, p.phase);
    else platform(g, p.phase);
    if (p.done) {
      const board = sign(p.name, p.id === 'garden' ? '#366551' : '#385a79');
      board.scale.setScalar(.72); board.position.set(1.24, p.id === 'garden' ? .04 : .17, .48);
      g.add(board);
    }
  }
  mergeStatic(g, g.children.filter(o => o.userData.communityTree), { bakeColors: true });
  return g;
}

// 规划、动工、落成用现场模型绘制。固定视角只缓存两个项目各四个阶段。
export function communitySketch(project, phase = project.phase) {
  const key = 'community:' + project.id + ':' + phase;
  const create = () => model({ ...project, phase, done: phase === project.phases.length });
  return icon(key, create, { size: 256, yaw: .45, pitch: .49, zoom: .94 });
}

function helper(row) {
  const g = group(.27, .09, .04);
  const coat = { he: '#72ab83', nuo: '#e6839b', shi: '#68a4b0', man: '#dc9452' }[row.npc];
  g.name = 'community-resident';
  g.add(box(.39, .48, .3, coat, 0, .19, 0, { r: .09 }),
    box(.5, .46, .43, '#f5ccaa', 0, .66, 0, { r: .085 }),
    box(.57, .2, .49, '#754338', 0, .99, 0, { r: .06 }),
    cyl(.39, .4, .08, '#f3c568', 0, 1.12, 0), cyl(.23, .25, .16, '#f7d188', 0, 1.19, 0));
  for (const d of [-1, 1]) {
    g.add(box(.13, .23, .16, '#764035', d * .11, 0, 0, detail),
      box(.06, .095, .025, '#512d28', d * .116, .85, .218, detail),
      box(.125, .35, .16, '#f6c7a7', d * .25, .32, .12, { r: .05, rz: .19 * d }));
  }
  const name = textPlane(row.resident, { color: '#6b3c32', height: .18, size: 42 });
  name.position.set(0, 1.62, .02); g.add(name);
  return g;
}

function dailyScenery(id) {
  const g = group();
  g.name = 'community-day-' + id;
  if (id === 'garden') {
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * .377, z = 1.08 - Math.abs(i - 4) * .048;
      g.add(cyl(.16, .11, .22, '#cb835f', x, .04, z, { seg: 10 }), flower(x, .26, z, blossoms[i % 4]));
    }
  } else {
    for (const x of [-1.7, 1.7]) g.add(box(.065, 1.62, .065, '#815240', x, .07, .78, detail));
    const lamp = glow('#fff4ad', '#ffb948', .6, 2.1);
    for (let i = -4; i <= 4; i++) {
      const y = 1.4 + i * i * .017;
      g.add(cbox(.43, .035, .035, '#906041', i * .38, y, .78, { ...detail, rz: i * .082 }),
        cyl(.1, .088, .18, lamp, i * .38, y - .2, .78, { seg: 8, cast: false }));
    }
  }
  return g;
}

function themeModel(theme, season) {
  const g = group();
  g.name = 'community-theme-' + theme;
  if (theme === 'night-lights') {
    const mat = glow('#fff4be', '#ffc14e', .27, 1.9);
    for (const x of [-1.7, 1.7]) for (const z of [-1.07, 1.09]) {
      g.add(cyl(.044, .06, .93, '#8d6848', x, .1, z, { seg: 8 }),
        box(.27, .34, .27, mat, x, 1.02, z, { r: .055, cast: false }),
        cyl(.05, .24, .16, '#5a8981', x, 1.35, z, { seg: 6 }));
    }
  } else if (theme === 'story-board') {
    const board = sign('共建小记', '#834446');
    board.position.set(-1.21, .16, .37);
    board.scale.setScalar(.68);
    g.add(board);
  } else if (theme === 'four-season') {
    for (const d of [-1, 1]) {
      g.add(box(.36, .38, .96, '#b77b59', d * 1.62, .1, .39, detail));
      for (let i = -1; i <= 1; i++) g.add(flower(d * 1.62, .5, .39 + .31 * i, seasons[season]));
    }
  }
  return g;
}

function insideIsland(x, z) {
  const dx = Math.abs(x) - 36, dz = Math.abs(z) - 12;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - 9 < -.65;
}

function safeSite(town, id) {
  const garden = id === 'garden';
  const desired = garden ? { x: 32.4, z: 8.4 } : { x: 39.2, z: 13.5 };
  const options = [];
  for (let z = garden ? 7.6 : 11.3; z <= (garden ? 11.6 : 17); z += .5) {
    for (let x = garden ? 29.5 : 31.5; x <= 41; x += .5) options.push({ x, z });
  }
  const distance = p => Math.hypot(p.x - desired.x, p.z - desired.z);
  options.sort((a, b) => distance(a) - distance(b));
  return options.find(p => {
    if (town.inter.some(i => Math.hypot(i.x - p.x, i.z - p.z) < 3.2)) return false;
    if (town.blocked(p.x + 2.35, p.z + 1.55, .4) || !insideIsland(p.x + 2.35, p.z + 1.55)) return false;
    for (let x = -2.05; x <= 2.05; x += .41) for (let z = -1.55; z <= 2.3; z += .385) {
      const xx = p.x + x, zz = p.z + z;
      if (!insideIsland(xx, zz) || town.blocked(xx, zz, .4) || town.onPath(xx, zz, .5)) return false;
    }
    return true;
  });
}

// 保存地块内野花野草原有矩阵，重置工程时恢复对应实例。
function groundCoverRecords(town, site) {
  const ground = [...(town.seasons?.grounds || [])].filter(([, r]) => r.kind === 'grass').map(([m]) => m);
  const meshes = new Set([...(town.seasons?.flowers?.keys?.() || []), ...ground]);
  const local = new THREE.Matrix4(), world = new THREE.Matrix4(), records = [];
  for (const mesh of meshes) {
    if (!mesh.isInstancedMesh) continue;
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, local);
      world.multiplyMatrices(mesh.matrixWorld, local);
      const x = world.elements[12], z = world.elements[14];
      if (Math.abs(x - site.x) < 1.9 && Math.abs(z - site.z) < 1.4) records.push({ mesh, index: i, matrix: local.clone() });
    }
  }
  return records;
}

function setGroundCover(records, hidden) {
  const zero = new THREE.Vector3(), matrix = new THREE.Matrix4();
  for (const row of records) {
    matrix.copy(row.matrix);
    if (hidden) matrix.scale(zero);
    row.mesh.setMatrixAt(row.index, matrix);
    row.mesh.instanceMatrix.needsUpdate = true;
  }
}
export function installCommunityScene(game, onVisit) {
  const town = game.town;
  const roots = new Map(), extras = new Map();
  game.communitySites = {};
  game.communityCover = {};
  for (const p of COMMUNITY_PROJECTS) {
    const site = safeSite(town, p.id);
    if (!site) { console.warn('公共建设暂未找到安全空位：' + p.id); continue; }
    game.communitySites[p.id] = site;
    game.communityCover[p.id] = groundCoverRecords(town, site);
    town.addRect(site.x - 1.92, site.x + 1.92, site.z - 1.39, site.z + 1.39, 'community');
    const done = () => community.info(p.id).done;
    town.inter.push(
      { id: 'community_' + p.id, x: site.x, z: site.z + 2.02, r: 1.8, prio: .12,
        label: () => p.name + (done() ? ' · 落成纪念' : ' · 分期建设'), act: () => onVisit(p.id, done()) },
      { id: 'community_' + p.id + '_use', x: site.x + 2.35, z: site.z + 1.55, r: 1.5, prio: .1,
        label: () => p.name + ' · ' + p.activity, act: () => onVisit(p.id, true) });
  }

  function rebuild() {
    const slices = communitySlices(), day = gameDayNo(), season = seasonForMonth(gameDate().month);
    const theme = COMMUNITY_PROJECTS.every(p => community.info(p.id).done) ? slices.theme : '';
    for (const project of COMMUNITY_PROJECTS) {
      const id = project.id, site = game.communitySites[id];
      if (!site) continue;
      const p = community.info(id), old = roots.get(id);
      if (!old || old.userData.community.phase !== p.phase) {
        if (old) { town.seasons?.clearSubtree(old); town.scene.remove(old); disposeSceneResources(old); }
        setGroundCover(game.communityCover[id], p.phase > 0);
        const root = model(p);
        root.position.set(site.x, 0, site.z);
        town.scene.add(root); roots.set(id, root);
        town.seasons?.scanTrees(root);
      }
      const lit = slices.meets[id] === day || slices.claims['together:' + id] === day;
      const prior = extras.get(id);
      const key = [p.phase, theme, theme === 'four-season' ? season : '', lit].join('/');
      if (prior?.userData.key === key) continue;
      if (prior) { town.scene.remove(prior); disposeSceneResources(prior); extras.delete(id); }
      const extra = group(site.x, 0, site.z);
      extra.name = 'community-extra-' + id;
      extra.userData.key = key;
      if (p.phase > 0 && !p.done) extra.add(helper(p.phases[p.phase]));
      if (theme) extra.add(themeModel(theme, season));
      if (lit) extra.add(dailyScenery(id));
      if (extra.children.length) {
        mergeStatic(extra, [], { bakeColors: true });
        town.scene.add(extra); extras.set(id, extra);
      }
    }
  }
  return rebuild;
}
