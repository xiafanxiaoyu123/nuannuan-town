// 翼尖、尾羽、颈长和喙形也用于辨种。角色朝本地 +X 飞，左右翼从肩与腕分两段拍动。
import { group } from '../core/kit.js';
import { bakeSubject as bake, oval, rod } from './coast-kit.js';

const CLOUD = '#fff9df', INK = '#243448', GREY = '#98b1c5';
const SPECS = {
  gull: { back: GREY, belly: CLOUD, head: CLOUD, tip: INK, bill: '#ffb02f', span: 1.05, beak: .31, beat: 5.7 },
  tern: { back: '#c2dbe6', belly: CLOUD, head: CLOUD, tip: '#4c6378', bill: '#e13d29', span: 1.12, beak: .345, beat: 6.9 },
  egret: { back: '#e3eeee', belly: '#fffcf4', head: '#fffcf4', tip: CLOUD, bill: '#f5ad2a', span: 1.19, beak: .47, beat: 4.2 },
  puffin: { back: INK, belly: CLOUD, head: INK, tip: '#36415a', bill: '#ec582c', span: .78, beak: .345, beat: 9.8 },
  cormorant: { back: '#26475d', belly: '#3d6570', head: '#243848', tip: '#283b4a', bill: '#f19535', span: 1.14, beak: .366, beat: 4.9 },
  kingfisher: { back: '#078fa0', belly: '#f48435', head: '#0590a4', tip: '#144b77', bill: '#283b59', span: .82, beak: .496, beat: 9.2 },
};

export function makeCoastBird(id) {
  const spec = SPECS[id] || SPECS.gull, body = group();
  const round = id === 'puffin' || id === 'kingfisher';
  const depth = round ? .315 : .244;
  body.name = 'coast-' + id;
  body.add(oval(spec.back, 0, 0, 0, .592, depth, depth * .868),
    oval(spec.belly, .057, -.094, 0, .512, depth * .795, depth * .781));
  addTail(body, spec, id);
  addHead(body, spec, id, round);
  const wings = [-1, 1].map(side => wing(side, spec, id));
  bake(body).add(...wings.map(w => w.shoulder));

  function fly(t, bank, tap) {
    const phase = t * spec.beat, flap = Math.sin(phase);
    const strength = .46 + .33 * Math.sin(t * 1.72 + .6) + tap * .35;
    for (const w of wings) {
      w.shoulder.rotation.x = -w.side * (.17 + strength * flap);
      w.wrist.rotation.x = w.side * (.39 - Math.sin(phase - .94) * strength * .62);
    }
    body.rotation.x = bank + .32 * tap;
    body.rotation.z = .032 * Math.cos(phase) + .14 * tap;
  }
  return { root: body, fly };
}

function addTail(body, spec, id) {
  const fork = id === 'tern', long = id === 'egret' || id === 'cormorant';
  for (const side of [-1, 1]) {
    const end = oval(spec.back, -.624, .023, side * .089, fork ? .433 : .281, .055, fork ? .068 : .116);
    end.rotation.set(0, side * (fork ? .375 : .14), -.113);
    body.add(end);
    const leg = long ? INK : '#eb8641', heel = [long ? -.99 : -.528, long ? -.22 : -.163, side * .092];
    body.add(rod(leg, .024, [-.22, -.132, side * .1], heel),
      oval(id === 'egret' ? '#aca345' : leg, heel[0] - .057, heel[1], heel[2], .108, .035, .056));
  }
}

function addHead(body, spec, id, round) {
  const long = id === 'egret' || id === 'cormorant', r = round ? .289 : long ? .19 : .235;
  const head = group(long ? .691 : .422, long ? .32 : round ? .144 : .131, 0);
  if (long) {
    body.add(oval(spec.belly, .443, .028, 0, .29, .161, .154),
      rod(spec.head, .125, [.513, .011, 0], [.404, .297, 0]),
      oval(spec.head, .549, .289, 0, .255, .129, .126));
  }
  head.add(oval(spec.head, 0, 0, 0, r * 1.12, r, r));
  if (id === 'tern') head.add(oval(INK, -.025, r * .52, 0, r * 1.23, r * .578, r * .952));
  const bill = oval(spec.bill, r * .824 + spec.beak * .5, -.048, 0,
    spec.beak * .623, id === 'puffin' ? .176 : .058, id === 'puffin' ? .148 : .066);
  bill.rotation.z = id === 'puffin' ? -.277 : -.055;
  head.add(bill);
  if (id === 'puffin') {
    head.add(oval('#f7c338', r * 1.07, -.037, 0, .09, .177, .148),
      oval(INK, r * .904, -.036, 0, .056, .153, .137));
  }
  if (id === 'cormorant') {
    head.add(oval('#ffe4ac', .148, -.099, 0, .141, .123, .14),
      oval('#dc7e42', r + spec.beak, -.096, 0, .039, .073, .036));
  }
  if (id === 'kingfisher') {
    head.add(oval('#18b7b5', -.147, .119, 0, .262, .131, .205));
    body.add(oval('#3fd3cd', -.303, .198, 0, .28, .085, .126));
  }
  for (const side of [-1, 1]) {
    const z = r * side;
    if (id === 'puffin') head.add(oval(CLOUD, .06, -.025, z * .59, .206, .216, .145));
    if (id === 'kingfisher') {
      head.add(oval('#e77a34', -.089, -.021, z * .837, .168, .089, .055),
        oval(CLOUD, -.184, -.124, z * .584, .135, .071, .058));
    }
    const rim = id === 'puffin' ? '#db5b36' : id === 'cormorant' ? '#67dcc6' : '#e2aa49';
    head.add(oval(rim, .073, .042, z * 1.018, .061, .064, .039),
      oval('#1c1c2c', .077, .042, z * 1.101, .05, .051, .034),
      oval('#fffbeb', .089, .063, z * 1.207, .018, .018, .014));
  }
  body.add(head);
}

function wing(side, spec, id) {
  const shoulder = group(.08, .073, side * .115);
  const wrist = group(.036, .052, side * .546 * spec.span);
  const narrow = id === 'tern' || id === 'kingfisher';
  const width = narrow ? .235 : .31;
  shoulder.add(oval(spec.back, .012, .032, side * .303 * spec.span, width, .116, .418 * spec.span));
  for (let i = 0; i < 5; i++) {
    const tip = i < 2 ? spec.tip : spec.back;
    const feather = oval(tip, .019 - i * .061, -.022, side * (.394 - .049 * i) * spec.span,
      .104, .049, (.564 - .071 * i) * spec.span);
    feather.rotation.y = -side * (.458 + .055 * i);
    wrist.add(feather);
  }
  wrist.add(oval(spec.back, -.006, .016, side * .134 * spec.span, width * .903, .083, .287 * spec.span));
  if (id === 'gull') wrist.add(oval(CLOUD, -.335, .013, side * .859 * spec.span, .071, .04, .08));
  bake(shoulder).add(bake(wrist));
  return { side, shoulder, wrist };
}
