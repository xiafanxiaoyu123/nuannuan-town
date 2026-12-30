// 共用三批实例：绒面椭球、折角喙与尾鳍、贴地影子和水纹。每只动物的关节变换直接写入矩阵。
import { THREE } from '../core/kit.js';

const PI = Math.PI, SIDES = [-1, 1];
const COAL = '#382437', MILK = '#fff8dc', BILL = '#ffad39', WHITE = '#fffdf3';
const CAPACITY = { down: 304, tip: 52, mark: 34 };

function markMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      attribute vec2 mark; varying vec2 vMark; varying vec2 vP;
      void main() {
        vMark = mark; vP = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vMark; varying vec2 vP;
      void main() {
        float radius = length(vP);
        float contact = 1. - smoothstep(.05, .97, radius);
        float crest = 1. - smoothstep(.012, .14, abs(radius - .78));
        vec3 color = mix(vec3(.115, .046, .022), vec3(.84, .99, 1.), vMark.x);
        gl_FragColor = vec4(color, mix(contact, crest, vMark.x) * vMark.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function instances(name, geometry, material) {
  const batch = new THREE.InstancedMesh(geometry, material, CAPACITY[name]);
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  batch.name = 'wildlife-' + name;
  batch.raycast = () => {}; batch.frustumCulled = false; batch.count = 0;
  batch.userData.noMerge = true;
  return batch;
}

function updateRange(attribute, count) {
  if (!attribute || !count) return;
  attribute.clearUpdateRanges?.();
  attribute.addUpdateRange?.(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

export function createWildlifeModels() {
  const group = new THREE.Group();
  group.name = 'town-wildlife'; group.visible = false;
  group.userData.noMerge = group.userData.renderGlobal = true;
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const down = instances('down', new THREE.SphereGeometry(1, 8, 5), material);
  const tip = instances('tip', new THREE.ConeGeometry(1, 2, 5).rotateX(PI / 2), material);
  const mark = instances('mark', new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), markMaterial());
  const values = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY.mark * 2), 2);
  values.setUsage(THREE.DynamicDrawUsage); mark.geometry.setAttribute('mark', values); mark.renderOrder = 2;
  const batches = [down, tip, mark];
  group.add(...batches);

  const point = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), axes = new THREE.Euler();
  const local = new THREE.Matrix4(), root = new THREE.Matrix4(), joint = new THREE.Matrix4(), limb = new THREE.Matrix4();
  const palette = new Map();
  let dropped = 0, closed = false;
  function transform(out, parent, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    turn.setFromEuler(axes.set(rx, ry, rz, 'YXZ'));
    out.compose(point.set(x, y, z), turn, size.set(sx, sy, sz));
    if (parent) out.premultiply(parent);
    return out;
  }
  function part(batch, parent, color, x, y, z, sx, sy, sz, rx, ry, rz) {
    if (batch.count >= batch.instanceMatrix.count) { dropped++; return; }
    if (!palette.has(color)) palette.set(color, new THREE.Color(color));
    batch.setColorAt(batch.count, palette.get(color));
    batch.setMatrixAt(batch.count++, transform(local, parent, x, y, z, sx, sy, sz, rx, ry, rz));
  }
  function print(x, y, z, sx, sz, opacity, ring = 0) {
    if (opacity < .01 || sx < .004) return;
    if (mark.count >= CAPACITY.mark) { dropped++; return; }
    values.setXY(mark.count, ring, opacity);
    mark.setMatrixAt(mark.count++, transform(local, null, x, y, z, sx, 1, sz));
  }

  function plumage(bird, gull, side) {
    const open = bird.spread, folded = 1 - open;
    const top = gull ? '#a3bacf' : bird.warm ? '#966355' : '#975334';
    const line = gull ? '#687e9f' : '#613b39';
    transform(limb, root, side * .157, .231, -.017, 1, 1, 1, 0, 0, side * open * (bird.wing + .2));
    const span = .05 + open * (gull ? .23 : .159);
    part(down, limb, top, side * span, .006, -.067 * folded, span + .026, .033 + .071 * folded, .126 + .074 * folded, .13);
    const bend = -side * open * .68;
    part(down, limb, line, side * span * 1.91, -.004, -.189 * folded - .041, span * .75, .029 + .023 * folded, .115, .24, 0, bend);
    part(down, limb, gull ? WHITE : '#efb276', side * (span + .047), .034, .063 - folded * .11, span * .53, .013 + .014 * folded, .106, .22);
    if (open > .16) {
      const feather = open * (gull ? .192 : .145);
      part(down, limb, line, side * span * 2.46, -.007 - open * feather * .52, -.041, feather, .018, .073, .13, side * .3, bend);
      part(down, limb, gull ? WHITE : '#f6d2b3', side * span * 2, .013, .018, .5 * feather, .015, .055, .1, 0, bend);
    }
    if (open > .82) return;
    const foot = side * (gull ? .054 : .074);
    part(down, root, BILL, foot, .088 + .036 * open, .003, .024, .072, .023);
    part(down, root, gull ? '#fca945' : '#bd6339', foot, .016 + .048 * Math.max(0, open - .36), .026, .044, .019, .065, 0, side * .34);
  }

  function birdModel(bird) {
    const gull = bird.site.species === 'gull', sleep = bird.state === 'roost';
    const chest = gull ? WHITE : bird.warm ? '#ffe2bb' : '#ffd390';
    const crown = gull ? WHITE : bird.warm ? '#845043' : '#a45931';
    const blink = sleep || Math.cos(bird.phase + bird.time * 1.62) > .995;
    const breath = .008 * Math.sin(bird.phase + bird.time * 4.15);
    const ground = bird.start[1];
    print(bird.x, ground + .009, bird.z, .38 * bird.size, .28 * bird.size, (gull ? .14 : .38) * (1 - bird.spread));
    transform(root, null, bird.x, bird.y, bird.z, bird.size, bird.size, bird.size, bird.pitch, bird.yaw, bird.bank);
    part(down, root, gull ? '#dfe7ee' : '#b6754a', 0, .236, -.037, .211, .178 + breath, .258, .16);
    part(down, root, chest, 0, .216, .066, .19, .159 + breath, .183, -.14);
    part(down, root, gull ? '#a4bdcf' : '#653848', 0, .289, -.278, .123, .05, .175, .26);
    const stretch = bird.pitch > 0 ? bird.pitch : 0;
    transform(joint, root, 0, (sleep ? .309 : .398) + breath - stretch * .24, sleep ? .036 : .104 + stretch * .23,
      1, 1, 1, sleep ? .42 : stretch * .79, sleep ? -.95 : 0, bird.tilt);
    part(down, joint, crown, 0, 0, 0, .17, .154, .158);
    part(down, joint, gull ? WHITE : MILK, 0, -.035, .057, .166, .108, .121);
    part(tip, joint, BILL, 0, -.014, .188, .066, .052, gull ? .099 : .074);
    if (!gull) part(down, joint, COAL, 0, -.119, .115, .054, .047, .039);
    for (const side of SIDES) {
      part(down, joint, COAL, .106 * side, .012, .136, .027, blink ? .007 : .034, .023);
      if (!blink) part(down, joint, WHITE, .105 * side, .026, .154, .009, .009, .008);
      part(down, joint, gull ? '#ffb3a4' : '#c76948', .151 * side, -.035, .075, .018, .024, .046);
      plumage(bird, gull, side);
    }
  }

  function crabModel(crab) {
    const flick = Math.sin(crab.time * 17) * crab.motion, s = crab.size;
    const shell = crab.warm ? '#cf4964' : '#ea5532';
    print(crab.x, crab.y + .008, crab.z, .46 * s, .258 * s, .42);
    transform(root, null, crab.x, crab.y, crab.z, s, s, s, 0, crab.yaw, flick * .041);
    part(down, root, shell, 0, .159, 0, .244, .144, .188);
    part(down, root, '#ffab59', 0, .115, .064, .191, .083, .14);
    for (const side of SIDES) {
      for (let i = 0; i < 3; i++) {
        const x = side * (.226 + .035 * Math.cos(i + flick));
        part(down, root, '#c34637', x, .082, (i - 1) * .087, .116, .032, .037, 0, .23 * (1 - i) * side, -side * (.67 + .17 * flick));
      }
      const wave = side === crab.site.side ? crab.wave : .07;
      transform(limb, root, side * (.173 + .035 * wave), .168, .089, 1, 1, 1, 0, 0, side * (.1 + .59 * wave));
      part(down, limb, '#b74539', side * .091, .051, .017, .128, .046, .052, 0, 0, side * .53);
      part(down, limb, '#ff7047', side * .19, .133, .035, .091, .092, .085);
      for (const sign of SIDES) part(tip, limb, '#ff9a49', side * .19 + sign * .046, .22, .036,
        .051, .053, .079, -PI / 2, 0, -sign * (.26 + wave * .21));
      part(down, root, shell, side * .091, .273, .11, .038, .076, .038);
      part(down, root, COAL, side * .091, .339, .11, .046, .052, .045);
      part(down, root, WHITE, side * .09, .353, .147, .014, .014, .013);
      part(down, root, '#ff9480', side * .132, .211, .14, .028, .015, .016, 0, side * .43);
    }
  }

  function fishModel(fish) {
    const { side, start } = fish.site;
    const s = fish.size, flick = Math.sin(fish.time * 12) * .5;
    const coral = side > 0, base = coral ? '#f77841' : '#479cc5', fin = coral ? '#ffbe58' : '#87e0d4';
    transform(root, null, fish.x, fish.y, fish.z, s, s, s, fish.pitch, fish.yaw, flick * .15);
    part(down, root, base, 0, 0, 0, .131, .152, .287);
    part(down, root, MILK, 0, -.004, .017, .139, .16, .068);
    part(down, root, fin, 0, .123, -.023, .035, .07, .119, .36);
    transform(joint, root, 0, 0, -.202, 1, 1, 1, 0, flick);
    for (const sign of SIDES) {
      part(down, root, COAL, sign * .088, .061, .182, .027, .03, .025);
      part(down, root, WHITE, sign * .097, .076, .198, .01, .01, .01);
      part(down, root, fin, sign * .122, .012, -.018, .036, .048, .094, 0, -sign * .52);
      part(tip, joint, fin, 0, sign * .059, -.112, .035, .079, .148, sign * .41);
    }
    const surface = start[1] + .018;
    if (fish.lift > 0) {
      const height = Math.min(1, fish.lift);
      print(fish.x, surface, fish.z, s * .34, s * .28, .34 * height);
      print(fish.x, surface, fish.z, s * .58, s * .58, .41 * (1 - height), 1);
    }
    if (fish.lift < .14 && !fish.splash) {
      const dx = Math.sin(fish.yaw) * s, dz = Math.cos(fish.yaw) * s;
      const wake = .36 + Math.sin(fish.time * 8 + fish.phase) * .041;
      print(fish.x - dx * .1, surface, fish.z - dz * .1, s * wake, s * wake, .64, 1);
      print(fish.x - dx * .48, surface, fish.z - dz * .48, s * .24, s * .24, .4, 1);
    }
    if (!fish.splash) return;
    const ring = .21 + .64 * (1 - fish.splash);
    print(fish.splashX, surface, fish.splashZ, s * ring, s * ring, fish.splash, 1);
    print(fish.splashX, surface, fish.splashZ, s * ring * .66, s * ring * .66, fish.splash * .65, 1);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.58 + fish.phase, r = ring * .77;
      const height = fish.splash * (1 - fish.splash);
      const y = surface + height * (1.25 + i * .17);
      part(down, null, '#d6ffff', fish.splashX + Math.cos(a) * r, y, fish.splashZ + Math.sin(a) * r, .032, .034 + .13 * height, .032);
    }
  }

  function clear() {
    group.visible = false;
    for (const mesh of batches) mesh.count = 0;
    dropped = 0;
  }
  function draw(actors) {
    if (closed) return;
    clear();
    for (const animal of actors) {
      if (!animal.active) continue;
      if (animal.site.species === 'fish') fishModel(animal);
      else if (animal.site.species === 'crab') crabModel(animal);
      else birdModel(animal);
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      updateRange(mesh.instanceMatrix, mesh.count);
      updateRange(mesh.instanceColor, mesh.count);
    }
    updateRange(values, mark.count);
    group.visible = down.visible;
  }
  function stats() {
    let draws = 0, triangles = 0, parts = 0;
    for (const batch of batches) {
      if (!batch.count) continue;
      draws++; parts += batch.count;
      triangles += batch.count * (batch.geometry.index?.count || batch.geometry.attributes.position.count) / 3;
    }
    return { draws, triangles, parts, dropped, closed };
  }
  function dispose() {
    if (closed) return;
    closed = true; clear(); group.removeFromParent();
    for (const batch of batches) { batch.dispose(); batch.geometry.dispose(); }
    material.dispose(); mark.material.dispose();
    group.clear(); palette.clear();
  }
  return { group, draw, clear, stats, dispose };
}
