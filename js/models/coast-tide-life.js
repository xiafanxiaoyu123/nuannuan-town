// 潮池里的六种小生物只在近看时建一次。可动的螯、壳、须各自合批，围绕真实关节活动。
import { THREE, group } from '../core/kit.js';
import { TAU, bakeSubject as bake, oval, rod } from './coast-kit.js';

const INK = '#39283f', PEARL = '#fffae8';

export function makeTideLife() {
  const root = group(), targets = [];
  const residents = [
    ['crab', -1.19, .34, crab], ['star', 1.26, -.55, star],
    ['shell', -.96, -.71, shell], ['anemone', 1.36, .44, anemone],
    ['shrimp', -1.27, .49, shrimp], ['snail', 1.05, -.64, snail],
  ].map(([id, x, z, build], index) => {
    const actor = build(), pivot = group(x, 0, z);
    pivot.name = 'coast-' + id;
    const target = group(0, actor.height, 0);
    actor.root.add(target);
    targets.push({ id, marker: target, pivot });
    pivot.add(actor.root);
    root.add(pivot);
    return { id, level: index >> 1, actor, pivot, x, z };
  });
  const ripples = makeSplash();
  root.add(ripples);
  function update(level, y, t, flash, pulse, calm) {
    ripples.visible = false;
    for (const entry of residents) {
      const { actor, pivot, id, x, z } = entry;
      pivot.visible = level === entry.level;
      if (!pivot.visible) continue;
      const tap = flash === id, wave = tap && !calm ? pulse : 0;
      pivot.position.set(x, y - .035, z);
      actor.pose(t, wave);
      if (!tap) continue;
      ripples.visible = true;
      ripples.position.set(x + actor.root.position.x, y + .022, z + actor.root.position.z);
      ripples.scale.setScalar(.9 + (calm ? 0 : .21 * wave));
      ripples.rotation.y = t * .8;
    }
  }
  return { root, targets, update };
}

function makeSplash() {
  const root = group(), foam = new THREE.MeshBasicMaterial({ color: '#fff7cc' });
  const ring = new THREE.Mesh(new THREE.RingGeometry(.846, .866, 48), foam);
  ring.rotation.x = -Math.PI * .5;
  root.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8, r = i % 2 ? .032 : .063;
    root.add(oval('#ffdf89', Math.sin(a) * .97, .038, Math.cos(a) * .97, r, r * 1.35, r));
  }
  return bake(root);
}

function eye(head, x, y, z, r) {
  head.add(oval(INK, x, y, z, r, r * 1.12, r),
    oval(PEARL, x + r * .16, y + r * .74, z + r * .53, r * .37, r * .37, r * .37));
}

function crab() {
  const shell = '#e34b37', coral = '#ff8650', body = group(), claw = group(-.32, .18, .08);
  body.add(oval(shell, 0, .19, 0, .39, .214, .28),
    oval(coral, .01, .205, .105, .334, .173, .204),
    oval('#ffe4ad', 0, .124, .193, .26, .112, .128));
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const knee = [side * (.47 + j * .037), .18, -.315 + j * .15];
      body.add(rod(coral, .048, [side * .24, .18, -.13 + j * .075], knee),
        rod(shell, .042, knee, [side * (.53 + j * .058), .025, -.387 + j * .188]));
    }
    const x = side * .151;
    body.add(rod(coral, .052, [x, .27, .135], [x, .42, .20]),
      oval(PEARL, x, .428, .2, .113, .12, .113));
    eye(body, x, .478, .257, .069);
  }
  body.add(rod(shell, .073, [.25, .167, .104], [.414, .121, .28]),
    oval(coral, .436, .128, .36, .106, .09, .138), oval(shell, .37, .139, .405, .066, .076, .122));
  claw.add(rod(shell, .083, [0, 0, 0], [-.211, .121, .111]),
    oval(shell, -.275, .219, .154, .219, .211, .159),
    oval(coral, -.392, .377, .13, .093, .157, .1),
    oval(coral, -.168, .36, .135, .086, .116, .092));
  bake(body).add(bake(claw));
  return { root: body, height: .215, pose(t, tap) {
    body.position.x = .164 * Math.sin(t * 1.15);
    body.rotation.y = .1 * Math.sin(t * .83) + .19 * tap;
    claw.rotation.x = .26 + .27 * Math.sin(t * 1.83) + .47 * tap;
    claw.rotation.z = -.19 - tap * .48;
  } };
}

function star() {
  const body = group(), rays = [];
  body.add(oval('#ed653f', 0, .136, 0, .338, .151, .346),
    oval('#ffcb51', 0, .205, 0, .246, .117, .257));
  for (let i = 0; i < 5; i++) {
    const segment = group(), joint = group();
    joint.rotation.set(0, i * TAU / 5 + .24, 0, 'YXZ');
    segment.add(oval('#ef714b', 0, .108, .377, .183, .119, .353),
      oval('#ffae43', 0, .169, .352, .156, .106, .348));
    for (let j = 0; j < 3; j++) {
      const r = .045 - j * .006;
      segment.add(oval('#ffe8ad', 0, .273 - j * j * .006, .285 + j * .119, r, r, r));
    }
    joint.add(segment);
    if (i === 1 || i === 4) rays.push(joint);
    else body.add(joint);
  }
  bake(body).add(...rays.map(bake));
  return { root: body, height: .19, pose(t, tap) {
    body.rotation.y = .13 * Math.sin(.71 * t) + tap * .41;
    rays.forEach((ray, i) => { ray.rotation.x = -.08 - tap * (.68 - i * .27); });
  } };
}

function clamValve(color, lip) {
  const valve = group();
  for (let i = -4; i <= 4; i++) {
    const a = i * .265, rib = group();
    rib.rotation.y = a;
    rib.add(oval(i % 2 ? color : lip, 0, .039, .44, .127, .101, .486 - .009 * i * i));
    valve.add(rib);
  }
  valve.add(oval(lip, 0, .008, .442, .474, .118, .422));
  return bake(valve);
}

function shell() {
  const lower = clamValve('#f18f98', '#ffcebb'), upper = clamValve('#c56192', '#ed8bab');
  const pearl = oval('#fffde6', 0, .251, .112, .194, .194, .194);
  pearl.material = new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#f5ffd4', emissiveIntensity: .34, roughness: .22 });
  lower.position.set(0, .086, -.413);
  upper.position.set(0, .154, -.413);
  const body = group(0, 0, 0, lower, upper, pearl);
  body.rotation.y = .18;
  return { root: body, height: .31, pose(t, tap) {
    upper.rotation.x = -1.04 - .15 * Math.sin(t * 2) - tap * .58;
    pearl.position.y = .291 + tap * .26;
  } };
}

function anemone() {
  const body = group(), crown = group(0, .206, 0), second = group(0, .212, 0);
  body.add(oval('#884779', 0, .147, 0, .377, .22, .377),
    oval('#f98574', 0, .244, 0, .395, .117, .395),
    oval('#ffcf6c', 0, .337, 0, .164, .079, .164));
  for (let i = 0; i < 17; i++) {
    const inner = i > 9, a = i * TAU / (inner ? 7 : 10);
    const fan = group(), radius = inner ? .284 : .512, h = inner ? .45 : .29 + .07 * (i % 2);
    const stem = oval(inner ? '#ff7799' : '#de5d85', radius * .73, h * .46, 0, .1, h * .72, .094);
    stem.rotation.z = inner ? -.236 : -.59;
    fan.add(stem, oval(inner ? '#ffa377' : '#ffb4be', radius, h, 0, .109, .11, .109));
    fan.rotation.y = a;
    (inner ? second : crown).add(fan);
  }
  bake(body).add(bake(crown), bake(second));
  return { root: body, height: .373, pose(t, tap) {
    crown.rotation.z = .165 * Math.sin(t * 1.9);
    second.rotation.x = .183 * Math.sin(t * 2.44);
    second.scale.y = 1 - .48 * tap;
    crown.scale.set(1 + tap * .19, 1 - tap * .32, 1 + tap * .19);
  } };
}

function shrimp() {
  const body = group(), tail = group(.28, .216, -.131);
  for (let i = 0; i < 6; i++) {
    const x = -.3 + i * .112, z = -.14 + .021 * (i - 3) ** 2;
    body.add(oval(i % 2 ? '#ffdeb6' : '#e76e59', x, .32 - .009 * i * i, z, .111, .149 - .009 * i, .17 - .009 * i),
      rod('#e96e4b', .026, [x, .248, z], [x - .11, .092, z + .194]));
  }
  body.add(oval('#ef7456', -.39, .32, .06, .233, .2, .235),
    oval('#ffbc8a', -.431, .268, .129, .203, .144, .21));
  for (const dir of [-1, 1]) {
    eye(body, -.519, .41, .118 + dir * .136, .064);
    const a = [-.741, .43, .271 + dir * .333];
    body.add(rod('#bc5639', .016, [-.497, .286, .156], a),
      rod('#bc5639', .013, a, [-.832, .27, .362 + dir * .465]));
  }
  for (let i = -1; i <= 1; i++) {
    const fin = oval(i ? '#f5946f' : '#d95749', .16 + .084 * i, -.034, .21 - .047 * i, .094, .07, .246);
    fin.rotation.y = .61 + .35 * i;
    tail.add(fin);
  }
  bake(body).add(bake(tail));
  return { root: body, height: .296, pose(t, tap) {
    body.position.set(-.09 * Math.sin(t), .083 + .06 * Math.cos(2 * t) + .18 * tap, -.27 * tap);
    body.rotation.y = -.19 + .22 * Math.cos(1.23 * t) - .5 * tap;
    tail.rotation.y = .37 * Math.sin(3.85 * t) + tap * .77;
  } };
}

function snail() {
  const body = group(), head = group(.32, .122, .059), whorl = group(-.095, .414, -.073);
  body.add(oval('#f2925b', 0, .121, .043, .606, .157, .224));
  whorl.add(oval('#9b66aa', 0, 0, 0, .415, .4, .37));
  let prev = [0, 0, .379];
  for (let i = 1; i <= 26; i++) {
    const a = i * .476, r = .335 * i / 26;
    const next = [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - (r / .394) ** 2) * .368];
    whorl.add(rod('#ffdc9b', .036, prev, next));
    prev = next;
  }
  whorl.rotation.x = -.82;
  head.add(oval('#ffc86c', .153, .053, .005, .221, .154, .196));
  for (const dir of [-1, 1]) {
    head.add(rod('#eca360', .023, [.174, .124, dir * .103], [.265, .324, dir * .18]));
    eye(head, .265, .325, dir * .18, .054);
  }
  bake(body).add(bake(whorl), bake(head));
  return { root: body, height: .334, pose(t, tap) {
    body.rotation.y = -.266 + .075 * Math.sin(1.26 * t);
    body.position.x = .134 * Math.sin(.63 * t);
    head.scale.setScalar(1 - .68 * tap);
    whorl.rotation.z = .112 * Math.sin(t) + .251 * tap;
  } };
}
