// 同一套小物用于摆放游戏和街边实景。以架板为 y=0，正面朝 +z，每件小物约占一格。
import { THREE, cyl, group, mat } from '../core/kit.js';

const CREAM = '#fff0ca', WHITE = '#fffafa', ROSE = '#ec546e', PEACH = '#fc9a75', PINK = '#ffacc0';
const JADE = '#279080', MINT = '#8be5be', GOLD = '#ffbd3e', WOOD = '#9e5839', NAVY = '#29436d', BLUE = '#51b8ed', GRAPE = '#8653cc';
const pi = Math.PI;

function shape(geometry, color, x, y, z, sx, sy, sz, angle = 0) {
  const mesh = new THREE.Mesh(geometry, mat(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.z = angle;
  return mesh;
}
const tile = (c, x, y, z, w, h, d, a) => shape(new THREE.BoxGeometry(1, 1, 1), c, x, y, z, w, h, d, a);
const bead = (c, x, y, z, w, h, d, a) => shape(new THREE.SphereGeometry(.5, 10, 7), c, x, y, z, w, h, d, a);
const disk = (c, y, h, r, bottom = r) => cyl(r, bottom, h, c, 0, y, 0, { seg: 14, cast: false });
const arch = (c, x, y, z, r, width, end = pi * 2) => shape(new THREE.TorusGeometry(r, width, 6, 20, end), c, x, y, z, 1, 1, 1);
const set = (...parts) => group(0, 0, 0, ...parts);
const turn = (obj, a) => { obj.rotation.z = a; return obj; };
const sides = make => [-1, 1].flatMap(make);
const radial = (n, make) => Array.from({ length: n }, (_, i) => make(i * 2 * pi / n, i));

function jar(body, cap) {
  return set(disk(body, .03, .51, .33, .3), disk(CREAM, .15, .26, .334, .317),
    disk(cap, .55, .13, .35), disk(WHITE, .51, .055, .37), bead(cap, 0, .285, .328, .23, .19, .036));
}

function flower(color, type) {
  const stem = set(disk('#bc6641', 0, .29, .28, .19), disk(PEACH, .25, .075, .3), disk(WOOD, .322, .025, .245),
    tile(JADE, 0, .55, 0, .047, .45, .05), sides(s => bead(s < 0 ? JADE : '#68ba66', s * .155, .47, .035, .39, .16, .16, s * .62)));
  const bud = group(0, .8, 0);
  if (type === 'sun') {
    bud.add(...radial(9, a => bead(color, Math.cos(a) * .22, Math.sin(a) * .22, 0, .33, .166, .13, a)),
      bead(WOOD, 0, 0, .04, .4, .4, .205), bead('#d8822b', 0, 0, .143, .19, .19, .03));
  }
  if (type === 'tulip') {
    bud.add(...sides(s=>bead(ROSE, s * .127, .04, 0, .29, .47, .33, -s * .36)),
      bead(color, 0, -.035, .086, .38, .38, .36));
  }
  if (type === 'sprout') bud.add(...sides(s=>bead(s < 0 ? '#4aa746' : '#9cd74d', s * .19, .02, 0, .55, .32, .18, s * .64)));
  if (type === 'hyacinth') bud.add(...radial(9, (a, i) =>
    bead(i % 2 ? GRAPE : color, Math.cos(a * 3) * .15, -.1 + i * .048, Math.sin(a * 3) * .12, .235, .23, .235)));
  stem.add(bud);
  return stem;
}

function star() {
  const outline = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = pi / 2 + i * pi / 5, r = i % 2 ? .25 : .49;
    outline[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  outline.closePath();
  const geo = new THREE.ExtrudeGeometry(outline, { depth: .12, bevelSize: .036, bevelThickness: .036, bevelSegments: 2 });
  return set(shape(geo, GOLD, 0, .45, -.05, 1, 1, 1), sides(s => bead(WOOD, s * .105, .47, .116, .055, .085, .04)));
}

const BAKERY = {
  loaf: () => set(tile('#bc5f25', 0, .24, 0, .78, .42, .5),
    [-1, 0, 1].map(i => bead('#ef9f3b', i * .246, .44, 0, .39, .46, .62)),
    tile(CREAM, 0, .22, .252, .72, .31, .025), tile(ROSE, 0, .22, .27, .12, .34, .03)),
  tart: () => set(disk('#cb7234', .02, .2, .45, .36), disk(CREAM, .22, .14, .425),
    radial(6, a => bead(WHITE, Math.cos(a)*.29, .37, Math.sin(a)*.29, .26, .24, .26)),
    bead('#e82b46', 0, .53, 0, .43, .5, .42), sides(s => bead(JADE, s*.09, .75, 0, .25, .09, .17, .32*s))),
  milk: () => set(disk(WHITE, 0, .58, .27), disk(WHITE, .57, .16, .16, .27), disk(WHITE, .72, .16, .155), disk(BLUE, .84, .115, .19),
    disk('#9edfff', .11, .33, .28), bead(WHITE, 0, .28, .28, .22, .22, .02)),
  jam: () => jar('#bc2047', ROSE),
  lamp: () => set(disk(NAVY, 0, .14, .33, .37), disk('#ffe07b', .14, .5, .262), disk(ROSE, .63, .21, .15, .365),
    sides(s=>tile(NAVY, s*.247, .4, .11, .049, .54, .049)), arch(GOLD, 0, .84, 0, .15, .038, pi)),
  cup: () => set(arch(PEACH, .31, .31, 0, .16, .055), disk('#dc7356', .02, .53, .35, .265),
    disk(CREAM, .51, .07, .36), disk('#7b3828', .575, .02, .313), sides(s=>tile(WHITE, s*.12, .6, 0, .15, .135, .16, s*.12))),
};

const GARDEN = {
  sprout: () => flower(MINT, 'sprout'), sun: () => flower(GOLD, 'sun'), tulip: () => flower(PINK, 'tulip'),
  can: () => set(arch(JADE, .29, .42, 0, .21, .05), arch(JADE, 0, .54, 0, .23, .04, pi),
    disk('#45baae', .02, .54, .244, .335), tile('#45baae', -.32, .4, 0, .16, .59, .18, .64),
    tile(GOLD, -.509, .65, 0, .3, .1, .23, .64), bead(CREAM, 0, .28, .275, .18, .18, .042)),
  honey: () => jar('#e18c19', GOLD), hyacinth: () => flower('#d899fd', 'hyacinth'),
};

const NEEDLE = {
  spool: () => set(disk(WOOD, 0, .11, .34), disk(GRAPE, .1, .52, .25), disk(PEACH, .61, .11, .34),
    [.18,.29,.42,.51].map(y=>disk('#c28ced', y, .04, .256)), tile(WHITE, .18, .6, .247, .042, .65, .04, -.43)),
  yarn: () => set(bead(ROSE, 0, .415, 0, .82,.82,.82), [-1,0,1].map(n=>turn(arch(PINK, 0, .4, .01, .402, .023), n*.24).rotateY(.82+n*.29)),
    sides(s=>tile(WOOD, s*.18, .66, 0, .046, .8, .046, -s*.36))),
  bow: () => set(sides(s=>[tile('#bc315f',s*.175,.21,0,.19,.43,.09,s*.61),
    bead('#f64d82',s*.26,.51,0,.52,.44,.31,s*.38),bead(PINK,s*.255,.535,.137,.28,.105,.044,s*.22)]), bead(GOLD,0,.485,.12,.23,.27,.22)),
  hat: () => set(disk('#e4a73b',0,.105,.52),disk('#ffdb78',.1,.36,.25,.33),disk(GRAPE,.11,.118,.32,.35),bead(ROSE,.21,.2,.24,.22,.22,.18)),
  dress: () => set(disk(GRAPE,0,.53,.17,.49),disk(PINK,.52,.32,.26,.17),disk(CREAM,.49,.105,.204),
    sides(s=>bead(ROSE,s*.275,.74,0,.28,.31,.32)),bead(CREAM,0,.835,0,.24,.13,.31),disk(PINK,.05,.08,.42,.48)),
  tin: () => set(disk('#db689c',.02,.31,.41),disk('#ffc4da',.33,.12,.44),disk('#f6a631',.45,.065,.24),
    sides(s=>bead(NAVY,s*.093,.518,0,.072,.02,.074))),
};

const SHORE = {
  fish: () => set(bead('#70ceec', .06,.35,0,.83,.57,.46), bead(WHITE, .05,.265,.115,.62,.26,.28),
    sides(s=>bead('#2186a8', -.355,.35+s*.12,0,.2,.37,.12,.54*s)),
    bead(BLUE,.02,.59,0,.31,.22,.14,-.28),bead(NAVY,.276,.41,.187,.114,.115,.053)),
  shell: () => set([-2,-1,0,1,2].map(i=>bead(i%2?PINK:PEACH, i*.147,.44,-Math.abs(i)*.05,.25,.83,.22,-i*.35)),
    bead(ROSE,0,.13,.07,.47,.2,.18),bead(WHITE,0,.235,.194,.25,.25,.25)),
  float: () => set(disk(WOOD,0,.99,.036),bead(ROSE,0,.53,0,.53,.68,.53),
    disk(CREAM,.46,.158,.276),disk(GOLD,.912,.085,.057)),
  bottle: () => set(disk('#59c6b5',0,.53,.29),disk('#59c6b5',.52,.19,.11,.29),disk(JADE,.7,.15,.125),disk(WOOD,.84,.1,.104),
    tile(CREAM,.018,.306,.282,.236,.39,.032,-.14),tile(NAVY,.022,.367,.303,.157,.036,.02,-.14),
    bead('#97edd5',-.187,.34,.211,.043,.26,.033)),
  boat: () => set(tile('#32628c',0,.14,0,.82,.26,.33),tile(ROSE,0,.27,0,1,.095,.38),tile(WOOD,0,.6,0,.048,.76,.048),
    [-1,1].map(s=>tile('#ffe0a8',s*.24,.145,.173,.103,.091,.02)),
    [0,1,2,3].flatMap(i=>sides(s=>tile(s<0?WHITE:BLUE,s*(.185-i*.04),.4+i*.115,0,.304-i*.08,.126,.073)))),
  beacon: () => set(disk(NAVY,0,.125,.307),disk(CREAM,.12,.52,.149,.259),disk(ROSE,.27,.19,.19,.233),
    disk(NAVY,.63,.069,.224),disk(GOLD,.69,.21,.141),disk(ROSE,.89,.163,.01,.235)),
};

const PRESS = {
  frame: () => set(tile(WOOD,0,.416,0,1,.82,.15),tile(CREAM,0,.416,.09,.9,.71,.035),
    tile(BLUE,0,.41,.116,.8,.588,.036),bead(GOLD,.15,.551,.15,.196,.196,.051),
    bead(JADE,-.119,.212,.145,.56,.231,.044),bead(MINT,.22,.21,.17,.35,.2,.066)),
  book: () => set(tile(JADE,0,.475,0,.705,.916,.292),tile(CREAM,.051,.476,0,.643,.832,.303),
    tile('#f4718d',.024,.475,.151,.74,.927,.049),tile(WHITE,.04,.585,.19,.444,.232,.022),
    tile('#ac2a5e',-.26,.48,.188,.041,.923,.03),tile(GOLD,.053,.581,.206,.286,.057,.02)),
  mail: () => set(tile('#efb987',0,.345,0,.992,.669,.212),tile('#fff6d8',0,.356,.031,.922,.591,.224),
    sides(s=>tile('#ce8255',s*.22,.508,.153,.53,.033,.02,.588*s)),bead('#cb365a',0,.369,.19,.24,.241,.115)),
  pen: () => set([-1,0,1].map(i=>tile([GOLD,BLUE,ROSE][i+1],i*.161,.67,0,.104,.669,.11,-i*.296)),
    disk('#c6578e',0,.477,.301,.249),disk('#ffb4c8',.451,.078,.318),disk(GOLD,.065,.081,.27)),
  camera: () => set(tile(NAVY,0,.324,0,.96,.603,.414),tile(CREAM,0,.493,0,.981,.159,.447),
    tile(WOOD,-.271,.665,0,.177,.077,.2),tile(NAVY,.079,.659,0,.339,.192,.269),
    bead('#1f3867',.03,.33,.216,.522,.522,.25),arch(WHITE,.03,.333,.321,.214,.042),
    bead('#4ab5d9',.03,.33,.345,.26,.26,.053),bead(WHITE,.089,.381,.375,.095,.095,.058)),
  star,
};

const MUSIC = {
  bell: () => set(arch(ROSE,0,.864,0,.15,.046,pi),disk('#ed9c21',.316,.525,.229,.322),disk('#ffda42',.194,.134,.338,.41),
    bead(PEACH,0,.151,0,.261,.269,.261),disk(ROSE,.646,.092,.259,.281),bead(CREAM,-.112,.55,.244,.054,.139,.036,-.23)),
  score: () => set(tile(CREAM,0,.453,0,.859,.849,.114),tile('#b8782e',0,.449,-.047,.926,.897,.153),
    [0,1,2,3,4].map(i=>tile('#b79992',0,.302+i*.095,.067,.746,.015,.016)),
    [-1,1].flatMap(s=>[bead(NAVY,s*.164,.42+.08*s,.087,.213,.162,.053,.333),tile(NAVY,.081+s*.164,.574+.063*s,.09,.047,.34,.055)]),
    tile(NAVY,.09,.73,.09,.386,.091,.059,.296)),
  quill: () => set(disk(NAVY,0,.24,.224,.312),disk(GOLD,.225,.095,.244),tile(WOOD,.081,.603,0,.04,.831,.04,-.368),
    bead('#66bdc6',.17,.741,0,.31,.705,.191,-.369),tile(CREAM,.129,.711,.095,.032,.618,.025,-.366)),
  moon: () => set(turn(arch('#fcbe33',0,.516,0,.346,.137,1.42*pi),pi*.38),
    bead('#ffe7a2',-.283,.666,.09,.094,.184,.071,-.491),bead(GOLD,.041,.103,0,.439,.187,.415)),
  candle: () => set(disk(WOOD,0,.123,.368,.272),disk(CREAM,.121,.565,.198),
    disk('#ffa868',.599,.102,.214),bead('#fc8015',.014,.865,0,.21,.393,.18,-.228),
    bead(GOLD,.009,.812,.066,.126,.185,.097),tile(WOOD,0,.703,0,.033,.101,.05)),
  harp: () => set(tile(WOOD,0,.088,0,.77,.161,.307),tile('#e2a036',.334,.54,0,.094,.826,.132),
    tile('#d1872c',-.17,.48,0,.171,.831,.239,.586),tile(WOOD,-.061,.87,0,.939,.103,.136,.212),
    [0,1,2,3,4].map(i=>tile(GOLD,.207-.11*i,.491+.078*Math.max(0,i-1),0,.029,.71-.167*Math.max(0,i-1),.035))),
};

const PIECES = { ...BAKERY, ...GARDEN, ...NEEDLE, ...SHORE, ...PRESS, ...MUSIC };

export function cornerPiece(key) {
  const model = PIECES[key]();
  model.name = 'corner-piece-' + key;
  return model;
}
