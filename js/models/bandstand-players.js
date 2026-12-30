// 木偶、乐器与拍槌以铰链为界合批。发音帧只转动这些组，不重画零件。
import { box, cbox, cyl, group } from '../core/kit.js';
import { PAINT as P, bead, curve, fuse, rod, star } from './bandstand-kit.js';

export function makePlayers() {
  const root = group(), bird = conductor();
  const voices = [chimes(), harp(), horn(), drum()];
  const choir = [-1,1].map(side => backingSinger(side));
  const parcel = drumCase();
  root.name = 'bandstand-ensemble';
  root.add(bird.root, ...voices.map(v => v.root), ...choir, parcel);
  return { root, bird, voices, choir, parcel };
}

function face(size, hat) {
  const head = group(0, .916, .031,
    bead(P.cream,0,0,0,.415,.364,.404), bead(P.white,0,-.074,.123,.393,.286,.317),
    bead(P.gold,0,-.045,.44,.125,.057,.14), bead(P.maple,0,-.102,.434,.093,.039,.089));
  for (const side of [-1, 1]) {
    head.add(bead(P.ink,side * .185,.021,.394,.041,.058,.026),
      bead(P.white,side * .178,.044,.418,.013),
      bead(P.pink,side * .267,-.056,.346,.053,.031,.027));
  }
  if (hat) {
    const cap = group(-.035,.31,-.008,
      cyl(.26,.21,.198,P.sea), cyl(.254,.242,.042,P.gold,0,.009),
      cyl(.27,.265,.05,P.ink,0,.184), bead(P.ink,0,.035,.171,.248,.029,.213),
      star(P.lemon,0,.13,.239,.082),
      bead(P.coral,-.16,.332,.014,.075,.209,.04,.5),
      bead(P.lemon,-.091,.295,.016,.067,.136,.031,.116));
    cap.rotation.z = .135;
    head.add(cap);
  } else {
    head.add(bead(P.cream,-.057,.345,0,.054,.12,.066,.57),
      bead(P.cream,.041,.327,0,.057,.102,.065,-.5));
  }
  head.scale.setScalar(size);
  return head;
}

function feet() {
  const toes = group();
  for (const side of [-1, 1]) toes.add(
    cyl(.035,.048,.21,P.cedar,side * .125,.032,.028,{seg:9}),
    bead(P.gold,side * .125,.052,.081,.104,.047,.152));
  return toes;
}

function conductor() {
  const root = group(0,.877,.18), body = group(0,.176,0,
    bead(P.ink,0,.26,0,.305,.325,.291),
    bead(P.sea,0,.363,0,.333,.329,.314),
    bead(P.white,0,.356,.155,.218,.291,.174),
    bead(P.gold,0,.241,.32,.027), bead(P.gold,0,.338,.332,.026),
    bead(P.coral,-.082,.484,.321,.094,.064,.042,.14),
    bead(P.coral,.082,.484,.321,.094,.064,.042,-.14),
    bead(P.red,0,.486,.358,.054));
  const wings = [-1,1].map(side => {
    const wing = group(.24 * side,.405,0,
      bead(P.ink,.134 * side,-.081,0,.228,.101,.151,-.455 * side),
      bead(P.mint,.18 * side,-.063,.053,.224,.103,.106,-.39 * side),
      bead(P.white,.321 * side,-.115,.06,.115,.079,.097,-.234 * side));
    if (side === 1) wing.add(rod(P.cocoa,.017,[.273,-.181,.073],[.562,.375,.083]),
      star(P.lemon,.566,.386,.087,.104));
    return fuse(wing, side === 1 ? 'bandstand-baton' : 'bandstand-wing');
  });
  const head = fuse(face(1, true), 'bandstand-head');
  head.position.y -= .176;
  fuse(body, 'bandstand-coat');
  body.add(head, ...wings);
  root.name = 'bandstand-conductor';
  root.scale.setScalar(1.093);
  root.add(body, fuse(feet()));
  return { root, body, head, wings };
}

function backingSinger(side) {
  const tint = side < 0 ? P.coral : P.mint;
  const singer = group(side * 1.44, 2.139, -.197,
    feet(), face(.9, false), bead(tint,0,.436,.009,.306,.347,.284),
    cyl(.353,.261,.117,P.gold,0,-.117,0,{seg:10}),
    rod(P.gold,.066,[0,-.079,0],[side*.67,-.079,-.73]),
    bead(P.white,0,.44,.12,.237,.26,.21),
    bead(tint,-.269,.44,0,.208,.09,.13,-.54),
    bead(tint,.269,.44,0,.208,.09,.13,.54));
  singer.scale.setScalar(.417);
  singer.rotation.y = -side * .337;
  return fuse(singer, 'bandstand-chorister-' + (side < 0 ? 'left' : 'right'));
}

function chimes() {
  const root = group(-1.058,.687,.692,
    box(1.068,.215,.62,P.cocoa), box(1.089,.08,.646,P.gold,0,.18),
    box(1.006,.112,.567,P.sea,0,.248));
  root.rotation.y = .21;
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * .158;
    root.add(cbox(.144,.065,.514 - i * .042, i % 2 ? P.cream : P.lemon, x,.381,.006),
      bead(P.gold,x,.42,.143 - i * .011,.024));
  }
  const roller = group(0,.521,-.195,
    cyl(.114,.114,.871,P.coral,0,-.435,0,{seg:16,rz:Math.PI / 2}));
  for (let i = 0; i < 8; i++) {
    const a = i * 1.504;
    roller.add(bead(P.lemon,(i - 3.5) * .102,.114 * Math.sin(a),.114 * Math.cos(a),.035));
  }
  for (const side of [-1,1]) root.add(
    box(.077,.25,.126,P.gold,side * .448,.32,-.191),
    bead(P.lemon,.466 * side,.528,-.196,.077));
  fuse(root, 'bandstand-chimes');
  root.add(fuse(roller, 'bandstand-cylinder'));
  return { root, roller };
}

function harp() {
  const root = group(-1.327,.682,-.095,
    box(.93,.128,.302,P.sea), box(.804,.075,.317,P.lemon,0,.103),
    curve(P.gold,.08,[[-.36,.14,0],[-.374,.799,0],[-.297,1.32,0],[.077,1.165,0],[.427,1.182,0]]),
    curve(P.maple,.089,[[-.309,.114,0],[.146,.349,0],[.317,.688,0],[.389,1.153,0]]),
    star(P.lemon,-.309,1.392,.06,.143));
  const strings = group();
  for (let i = 0; i < 6; i++) {
    const x = -.244 + i * .094;
    strings.add(rod(P.cream,.012,[x,.159 + i * .05,0],[x,1.278 - Math.min(i,3) * .04,0]));
    root.add(bead(P.lemon,x,1.263 - Math.min(i,3) * .04,.088,.027));
  }
  const pick = group(-.317,.23,.04,
    rod(P.ink,.03,[0,0,0],[.299,.427,.042]),bead(P.coral,.299,.427,.042,.073,.097,.045));
  root.rotation.y = .22;
  fuse(root, 'bandstand-harp');
  root.add(fuse(strings, 'bandstand-strings'),fuse(pick, 'bandstand-harp-pick'));
  return { root, strings, pick };
}

function horn() {
  const root = group(1.324,.68,-.155, cyl(.303,.387,.177,P.sea), cyl(.32,.32,.043,P.gold,0,.17));
  const brass = group(0,.19,0,
    curve(P.gold,.082,[[.34,.945,0],[.349,.34,0],[.116,.1,0],[-.151,.123,0],[-.3,.294,0],[-.287,.715,0],[.044,.76,0],[.038,.405,0]]),
    curve(P.lemon,.044,[[.074,.418,.09],[-.057,.265,.09],[-.143,.577,.09],[-.056,.633,.09],[.172,.666,.09],[.198,.183,.09]]));
  const bell = group(.33,.764,0,
    cyl(.334,.085,.34,P.gold), cyl(.351,.345,.063,P.lemon,0,.314),
    cyl(.304,.29,.019,P.cocoa,0,.375), cyl(.205,.2,.015,P.cedar,0,.392),
    cyl(.127,.125,.014,P.ink,0,.404));
  bell.rotation.x = .765;
  bell.rotation.z = -.37;
  brass.add(bell);
  for (let i = 0; i < 3; i++) {
    const x = -.15 + i * .116;
    brass.add(cyl(.028,.032,.365,P.cedar,x,.553,.088,{seg:9}),
      cyl(.057,.052,.04,P.cream,x,.916,.088,{seg:10}));
  }
  root.rotation.y = -.28;
  fuse(root, 'bandstand-bass');
  root.add(fuse(brass, 'bandstand-horn'));
  return { root, brass };
}

function drumCase() {
  const chest = group(1.083,.687,.66,
    box(.888,.357,.51,P.sea,0,0,0,{r:.059}),
    box(.908,.094,.527,P.mint,0,.314,0,{r:.04}),
    cbox(.322,.051,.071,P.cocoa,0,.496,0), star(P.lemon,0,.213,.255,.126));
  for (const side of [-1,1]) chest.add(box(.062,.413,.543,P.gold,side*.313),
    box(.053,.116,.074,P.cocoa,side*.135,.394));
  chest.rotation.y = -.218;
  return fuse(chest, 'bandstand-drum-case');
}

function drum() {
  const root = group(1.083,.685,.66, cyl(.452,.442,.455,P.coral),
    cyl(.48,.48,.066,P.gold), cyl(.479,.479,.062,P.gold,0,.41),
    cyl(.442,.442,.025,P.cream,0,.467));
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, next = a + Math.PI / 8;
    root.add(rod(P.lemon,.014,[Math.sin(a) * .458, i % 2 ? .42 : .045, Math.cos(a) * .458],
      [Math.sin(next) * .458, i % 2 ? .045 : .42, Math.cos(next) * .458]));
  }
  const sticks = [-1,1].map(side => {
    const stick = group(side * .373,.5,-.187, rod(P.cocoa,.021,[0,0,0],[-side * .281,.106,.312]),
      bead(P.coral,-side * .281,.107,.312,.08));
    root.add(cyl(.037,.053,.218,P.sea,.373 * side,.35,-.187,{seg:9}));
    return fuse(stick, side === 1 ? 'bandstand-beater-right' : 'bandstand-beater-left');
  });
  fuse(root, 'bandstand-drum');
  root.add(...sticks);
  return { root, sticks };
}
