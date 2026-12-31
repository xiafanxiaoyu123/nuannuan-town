// 水族箱、鱼谱和钓场共用一套雕塑。颜色、关节与光点都写入同一个网格。
import { THREE } from '../core/kit.js';
import { FISH } from '../shared/fish-catalog.js';
import { AquariumSculpt } from './aquarium-sculpt.js';

const species = new Map(FISH.map(f => [f.id, f]));
const SIDES = [-1, 1], INK = '#332742', MILK = '#fff9e7';
const FIN = 1, WING = 2, MOUTH = 3, LIGHT = 4, LURE = 5;
const fishLength = { ray:1.58, puffer:1.14 };

// 同种鱼的外观变体只参与绘制，图鉴和结算仍使用原来的 fishId。
const markings = {
  silver:   { back:'#689ccd', edge:'#4c86b6', tip:'#cbf9ff', height:.82 },
  spot:     { back:'#43a7af', edge:'#287d97', tip:'#b4ffeb', height:.91 },
  whisker:  { back:'#b96053', edge:'#9a4d45', tip:'#ffda91', height:.92 },
  blue:     { back:'#284fa3', edge:'#214592', tip:'#71f4f6', height:.89, sail:1.62 },
  koi:      { back:'#ffede0', edge:'#de4d38', tip:'#ffe4b9', height:.91 },
  stripe:   { back:'#ee6793', edge:'#9960c7', tip:'#ffd5ea', height:1.15 },
  ribbon_f: { back:'#9d66de', edge:'#8a57cc', tip:'#8ef7ff', height:.86 },
  lantern:  { back:'#483881', edge:'#2e275c', tip:'#59eadf', height:1.13 },
  gold:     { back:'#ff932f', edge:'#e97028', tip:'#ffef92', height:1.11 },
  f_sakura: { back:'#f580a2', edge:'#de527f', tip:'#fff4ed', height:1.15 },
  f_summer: { back:'#308771', edge:'#18796a', tip:'#ceeb7f' },
  f_snow:   { back:'#81c9f2', edge:'#528dd2', tip:'#e0fffd' },
  puffer:   { back:'#eda045', edge:'#d97a30', tip:'#ffdd89' },
  f_harvest:{ back:'#ed7332', edge:'#b74929', tip:'#ffdf81' },
};

function face(mesh, x, y, z, r, lip, cheek = z+r*.16) {
  for (const side of SIDES) {
    const eye = (tone, dx, dy, depth, w, h, detail, joint) =>
      mesh.oval(tone, x+dx*r, y+dy*r, side*(z+depth*r), w*r,h*r,r*.34,0,detail,joint);
    eye('#fff7df',0,0,0,1.16,1.21,12);
    eye(INK,.06,.035,.18,.96,1.03,12);
    eye('#875572',.08,-.36,.24,.66,.54,9);
    eye('#231f3c',.1,.18,.34,.74,.72,10);
    eye('#fffefd',.34,.48,.59,.31,.31,8,LIGHT);
    eye('#ffe8c8',-.28,-.36,.34,.135,.135,6,LIGHT);
    mesh.oval('#ff9091',x-r*.98,y-r*1.23,cheek*side,r*.75,r*.31,.021,.04,8);
  }
  if (!lip) return;
  mesh.oval('#f27d63',lip,-.035,0,.039,.027,.058,0,8,MOUTH);
  mesh.oval('#ffcca1',lip-.007,-.063,0,.03,.019,.044,0,7,MOUTH);
}

// 鱼鳍沿弧线展宽再收尖，扇面中心隆起；自由缘和根部的颜色分别取样。
function plume(mesh, style, stations, joint=0) {
  let prev;
  const arc = [-1,-.55,0,.55,1];
  for (const [i,[x,y,z,dx,dy,dz,flex=joint]] of stations.entries()) {
    const last = i===stations.length-1;
    const row = arc.map(u => {
      const edge = Math.abs(u)===1;
      const tint = last ? style.tip : edge ? style.edge : u===0 ? style.tip : style.fin;
      return mesh.point(x+dx*u, y+dy*u, z+dz*u+(1-u*u)*.017*Math.sign(z||1), tint, flex);
    });
    if (prev) mesh.strip(prev,row);
    prev=row;
  }
}

function tail(mesh, f, x, size) {
  const silk = f.ribbon, fan = f.id==='gold' || f.petal, long = f.id==='blue';
  for (const sign of SIDES) {
    const k = size*(silk && sign<0 ? .83 : 1);
    const h = k*sign*(long ? 1.22 : 1), w = fan ? 1.38 : 1;
    const edge = silk ? .52 : .37;
    plume(mesh,f,[
      [x,-.01,0,0,.046*h,0],
      [x-.082*k,.038*h,0,.018*w,.064*h*w,0],
      [x-.17*k,.103*h,0,.052*w,.073*h*w,0],
      [x-.247*k,.186*h,.006,.079*w,.067*h*w,0],
      [x-.314*k,.231*h,.014,.064*w,.048*h*w,0],
      [x-edge*k,(fan ? .236 : .267)*h,.023,.03*w,.029*h,0],
      [x-(edge+.037)*k,(silk ? .215 : fan ? .209 : .283)*h,.028,.003,.003,0],
    ]);
  }
  if (fan || silk) plume(mesh,f,[
    [x,-.02,.004,0,.03,0],[x-.18,-.02,.025,0,.071,0],
    [x-.32,-.012,.052,0,.085,0],[x-(silk ? .57 : .406),.043,.067,.014,.006,0],
  ]);
}

function fins(mesh,f,x,z) {
  for (const side of SIDES) {
    const reach = f.ribbon ? 1.45 : 1;
    plume(mesh,f,[
      [x,.003,(z-.035)*side,0,.015,0,FIN],
      [x-.038,-.042,(z+.022)*side,-.023,.037,0,FIN+.14],
      [x-.086,-.081,(z+.059)*side,-.031,.045,0,FIN+.41],
      [x-.144,-.112,(z+.096)*side,-.019,.039,0,FIN+.66],
      [x-.191*reach,-.123,(z+.12)*side,.003,.024,0,FIN+.82],
      [x-.208*reach,-.102*reach,(z+.13)*side,.002,.003,0,FIN+.98],
    ],FIN);
  }
}

function crest(mesh, f, scale) {
  const top = .26*scale;
  const lift = .112*(f.sail||1);
  plume(mesh,f,[
    [-.066,top-.088,0,.186,.006,0],
    [-.093,top-.006,0,.153,.022,0],
    [-.12,top+lift*.51,0,.117,.025,0],
    [-.166,top+lift*.88,0,.068,.021,0],
    [-.232,top+lift,0,.011,.001,0],
  ]);
  if (f.ribbon || f.sail) plume(mesh,f,[
    [-.177,top-.09,0,.114,.01,0],
    [-.24,top+.026,0,.086,.013,0],
    [-.304,top+.061,0,.047,-.007,0],
    [-.374,top+.068,0,.021,-.019,0],
    [f.ribbon ? -.53 : -.413,top+(f.ribbon ? .051 : .046),0,.008,-.014,0],
    [f.ribbon ? -.648 : -.44,top+(f.ribbon ? .09 : .014),0,.002,.002,0],
  ]);
}

function markingsOnSide(mesh, f, side) {
  const z=.184*side;
  if (f.id === 'silver' && !f.spot) {
    for (const [x,y,d] of [[-.25,.048,.143], [-.153,.005,.174], [-.067,.068,.18]]) {
      mesh.oval('#f6ffff',x,y,d*side,.027,.014,.009,-.1,7,LIGHT);
    }
  }
  if (f.spot) {
    for (const [x,y,d,r] of [[-.285,.04,.135,.041],[-.174,.092,.156,.056],[-.073,.033,.183,.04],[.042,.113,.161,.049]]) {
      mesh.oval('#399599',x,y,d*side,r,r,.018);
      mesh.oval('#e1fff2',x+.006,y+.007,(d+.008)*side,r*.45,r*.45,.015);
    }
  }
  if (f.patch) {
    mesh.oval(f.patch,.093,.103,z*.87,.136,.112,.043,.41);
    mesh.oval(f.patch,-.224,.029,z*.78,.108,.122,.043,-.32);
    mesh.oval(f.patch2,-.059,-.023,z,.056,.05,.019,-.23);
    mesh.oval(f.patch,.309,.152,z*.5,.109,.057,.054,-.21);
  }
  if (f.petal) {
    for (let i=0;i<5;i++) {
      const a = Math.PI*2*i/5;
      mesh.oval(f.petal,-.077+.063*Math.cos(a),.044+.065*Math.sin(a),z,.055,.032,.024,a);
    }
    mesh.oval('#ffb74d',-.077,.044,z+.018*side,.034,.034,.021);
    mesh.oval(MILK,-.254,.022,z*.8,.048,.022,.023,-.55);
  }
  if (f.flake) {
    for (let i=0;i<3;i++) mesh.oval('#669ede',-.087,.035,z,.133,.015,.014,i*Math.PI/3);
    mesh.oval('#ffffff',-.087,.035,z+.011*side,.037,.037,.017,0,6,LIGHT);
  }
  if (f.fest==='summer') {
    for (const x of [-.115,.005,.124]) mesh.oval('#634056',x,-.126,side*.158,.015,.027,.019,-.31);
  }
  if (f.whisker || f.patch) {
    const reach = f.whisker ? .758 : .635;
    mesh.tube(f.whisker ? '#934b38' : f.fin,[
      [.469,-.027,.052*side,.016],[.522,-.029,.085*side,.016],
      [.539,-.057,.107*side,.015],[.563,-.096,.127*side,.014],
      [.585,-.112,.143*side,.013],[reach-.021,-.127,.158*side,.011],
      [reach,-.112,.167*side,.007],
    ],6);
  }
  if (f.id==='gold') {
    for (const [x,y,d] of [[.045,.118,.163],[-.098,.112,.168],[-.224,.082,.145],[-.027,.022,.184],[-.171,.008,.169]]) {
      mesh.tube('#fff4b4',[[x+.033,y-.033,d*side,.009],[x-.015,y-.032,d*side,.012],
        [x-.036,y,d*side,.011],[x-.017,y+.029,d*side,.006]],5);
    }
  }
  if (f.shape==='lantern' || f.sail || f.whisker) {
    for (let i=0;i<4;i++) {
      const point = f.shape==='lantern';
      const radius = (point ? .036 : .025)-i*.003;
      mesh.oval(f.lamp||MILK,.075-i*.109,.032+i*.009,[.183,.187,.171,.136][i]*side,radius,radius,.023,0,7,point ? LIGHT : 0);
    }
  }
}

function skinColor(f, j, vertical) {
  if (vertical<-.44) return f.belly || MILK;
  if (f.stripe && (j===4 || j===8 || (j===11 && f.fest==='summer'))) return f.stripe;
  if (vertical>.74) return f.back;
  return f.color;
}

function streamFish(mesh,f) {
  const width=f.height||1;
  // 从尾柄到圆吻，一圈同时决定鱼背、侧线和腹部，不再单独拼头部。
  const profile = [
    [-.51,.047,.032,-.012],[-.401,.087,.072,-.008],[-.316,.142,.106,.002],[-.24,.194,.143,.007],
    [-.174,.226,.162,.012],[-.11,.248,.18,.015],[-.055,.26,.185,.012],[.005,.269,.188,.01],
    [.065,.273,.188,.009],[.124,.27,.181,.006],[.191,.259,.174,.003],[.226,.25,.17,.003],
    [.301,.226,.158,.003],[.38,.192,.138,.007],[.454,.137,.098,0],[.493,.085,.063,-.013],
    [.513,.04,.028,-.022],[.517,.006,.004,-.025],
  ];
  let prev=null;
  const n=mesh.low ? 10 : 16;
  for (const [j,[x,h,d,y]] of profile.entries()) {
    const ring=[];
    for (let i=0;i<n;i++) {
      const angle=Math.PI*2*i/n, v=Math.cos(angle);
      ring.push(mesh.point(x,y+v*h*width,Math.sin(angle)*d,skinColor(f,j,v)));
    }
    if (prev) mesh.strip(prev,ring,true);
    prev=ring;
  }
  tail(mesh,f,-.424,f.id==='silver' ? .84 : 1);
  crest(mesh,f,width);
  for (const side of SIDES) markingsOnSide(mesh,f,side);
  fins(mesh,f,.142,.183);
  face(mesh,.327,.046,.151,.082,.512);
  if (f.shape!=='lantern') return;
  mesh.tube(f.fin,[[.19,.225,0,.018],[.248,.351,0,.018],[.337,.438,0,.017],
    [.438,.46,0,.016],[.537,.421,0,.014],[.578,.347,0,.018]],6,LURE);
  mesh.oval('#ffb54c',.579,.315,0,.105,.109,.094,0,10,LURE);
  mesh.oval(f.lamp,.588,.322,0,.097,.1,.105,0,10,LURE);
  for (const s of SIDES) mesh.oval(MILK,.61,.345,s*.088,.042,.042,.025,0,7,LURE);
}

function puffer(mesh,f) {
  let prev;
  const sides=mesh.low ? 14 : 20;
  for (let i=0;i<=14;i++) {
    const lat = (i/14-.5)*Math.PI, radius=Math.max(.002,Math.cos(lat));
    const ring=[];
    for (let j=0;j<sides;j++) {
      const a=j*Math.PI*2/sides;
      const r=f.smooth ? radius*(1+.045*Math.cos(8*a)) : radius;
      const color=i<6 ? f.belly : i>10 ? f.back : f.smooth&&j%2===0 ? f.fin : f.color;
      ring.push(mesh.point(.371*r*Math.cos(a),.345*Math.sin(lat),.305*r*Math.sin(a),color));
    }
    if (prev) mesh.strip(prev,ring,true);
    prev=ring;
  }
  tail(mesh,f,-.299,.68);
  if (f.smooth) {
    mesh.tube(f.stem,[[0,.301,0,.04],[-.019,.375,0,.037],[-.093,.437,0,.019]]);
    mesh.oval('#9cc557',.077,.381,0,.121,.039,.051,.21);
  } else {
    for (let i=0;i<5;i++) {
      const a=.91+i*.461, x=Math.cos(a), y=Math.sin(a);
      mesh.tube(f.fin,[[x*.323,y*.286,0,.056],[x*.396,y*.363,0,.039],[x*.433,y*.407,0,.009]],7);
    }
    for (const s of SIDES) {
      for (const [x,y,z] of [[-.224,.045,.244],[-.142,.162,.237],[-.062,.066,.292],[.018,.176,.26]]) {
        mesh.oval('#f29f43',x,y,z*s,.034,.034,.025);
      }
    }
  }
  fins(mesh,f,.052,.30);
  face(mesh,.195,.057,.262,.085,.37,.297);
}

// 鱼王的小冠与鱼身共用材质和网格。三枚珠尖正反两面都能看到。
function crown(mesh, center, base) {
  const gold = '#ffbd34';
  mesh.oval('#e48a27',center,base,0,.156,.043,.123,0,12);
  for (const side of [-1,0,1]) {
    const x = center + .115*side, y = base + (side ? .15 : .214);
    mesh.tube(gold,[[x,base,0,.074],[x+.017*side,base+.067,0,.069],[x+.046*side,y,0,.014,'#fff18a']],7);
    mesh.oval('#fff28f',x+.046*side,y,0,.033,.033,.033,0,7,LIGHT);
  }
  mesh.oval('#ff658a',center,base+.073,.01,.042,.054,.082);
}

function moonRay(mesh, f) {
  const royal = f.royal;
  const body=royal ? '#7876dc' : '#9dbafa', edge=royal ? '#493586' : '#638ed7';
  const inner=royal ? '#b983eb' : '#7ce5f7', stars=royal ? '#ffe689' : MILK;
  mesh.oval(body,.04,.017,0,.474,.148,.334,0,16);
  mesh.oval('#f6fbff',.079,-.063,0,.421,.103,.312,0,12);
  for (const side of SIDES) {
    let prev;
    for (let i=0;i<=12;i++) {
      const u=i/12, z=side*(.135+.625*u), x=.023-.42*u*u;
      const y=.022+.108*u*u, w=.377*Math.pow(1-u,.75)+.012;
      const row=[-1,-.84,-.57,-.18,.34,.79,1].map(v=>{
        const tint=Math.abs(v)>.9 ? edge : Math.abs(v)>.65 ? inner : body;
        return mesh.point(x+w*v,y+.057*(1-v*v)*(1-u),z,tint,WING);
      });
      if (prev) mesh.strip(prev,row);
      prev=row;
      if (i>1 && i<11 && i%2===0) {
        const r=.044-.0016*i;
        mesh.oval(stars,x-.047,y+.07*(1-u)+.014,z,r,.019,r,0,7,WING);
      }
    }
    mesh.tube(body,[[.367,0,side*.116,.064],[.487,.021,side*.142,.049],[.549,.094,side*.163,.016]]);
    mesh.oval(INK,.321,.109,.159*side,.053,.041,.048,0,10);
    mesh.oval(MILK,.334,.14,.168*side,.019,.018,.019,0,7,LIGHT);
    mesh.oval('#f89ab8',.265,.095,.212*side,.049,.021,.028,0,7);
  }
  mesh.tube(edge,[[-.255,.007,0,.042],[-.482,.015,0,.032],[-.71,.079,0,.019],[-.918,.129,0,.012]]);
  mesh.oval(stars,-.921,.129,0,.058,.054,.053,0,9,LIGHT);
  if (royal) crown(mesh,.055,.16);
  else {
    mesh.oval(stars,.032,.163,0,.095,.016,.092,0,13);
    mesh.oval(body,.066,.172,0,.083,.016,.078,0,12);
  }
}

function fishMaterial(glow, puffer) {
  return new THREE.ShaderMaterial({
    side:THREE.DoubleSide, toneMapped:false,
    uniforms:{
      pulse:{value:0}, effort:{value:0}, nibble:{value:0}, water:{value:0},
      glow:{value:glow ? .16 : 0}, puffer:{value:puffer ? 1 : 0},
    },
    vertexShader:`
      attribute vec3 tint; attribute float joint;
      uniform float pulse, effort, nibble, puffer;
      varying vec3 skin, n; varying float lamp;
      void main(){
        vec3 p = position;
        float tail = smoothstep(.04,.87,-p.x);
        p.z += tail*(.15+effort*.123)*sin(pulse+p.x*2.3);
        p.x += tail*.042*cos(pulse*2.+p.x);
        p.y += tail*(.041+effort*.04)*cos(pulse+p.x*2.3);
        if (joint>=1. && joint<2.) {
          p.z += sign(p.z)*.077*(joint-1.)*cos(pulse*1.32);
          p.y += .038*(joint-1.)*sin(pulse*1.32);
        }
        if (joint==2.) p.y += pow(abs(p.z),1.7)*.245*sin(pulse*.64-abs(p.z)*3.);
        if (joint==3.) p.x += .027*nibble;
        if (joint==5.) p.x += .028*sin(pulse*.67)*smoothstep(.2,.42,p.y);
        p.yz *= 1.+puffer*(.065*sin(pulse*.58)+effort*.13);
        skin=tint; n=normalize(normalMatrix*normal); lamp=step(3.5,joint);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 skin,n; varying float lamp;
      uniform float glow,water,pulse;
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing ? 1. : -1.);
        float shine=clamp(dot(N,normalize(vec3(.25,.85,.8))),0.,1.);
        float rim=pow(1.-abs(N.z),2.7);
        vec3 color=skin*(.81+.235*shine+glow*.12);
        color+=vec3(.14,.16,.15)*pow(shine,22.);
        color=mix(color,vec3(.22,.18,.37),rim*.26);
        color+=vec3(.12,.2,.23)*rim*max(N.y,0.);
        color*=mix(vec3(1.),vec3(.93,.91,1.),water);
        color+=glow*vec3(.14,.18,.28)+lamp*(.25+.05*sin(pulse))*vec3(1.,.84,.57);
        gl_FragColor=vec4(pow(max(vec3(0.),color),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function createAquariumFish(id, low = false, variant = '') {
  const spot = id==='silver' && variant==='spot';
  const ribbon = id==='stripe' && variant==='ribbon_f';
  const f = {
    ...species.get(id), ...markings[spot || ribbon ? variant : id],
    spot, ribbon, royal:variant==='legendary',
  };
  if (!f.color) throw new RangeError('未知鱼种 ' + id);
  const shape = new AquariumSculpt(low);
  if (f.shape==='ray') moonRay(shape,f);
  else if (f.shape==='puffer') puffer(shape,f);
  else streamFish(shape,f);
  if (f.royal && f.shape !== 'ray') crown(shape, .17, f.shape === 'puffer' ? .32 : .26*(f.height || 1));
  const mesh = new THREE.Mesh(shape.finish(), fishMaterial(f.glow, f.shape==='puffer'));
  mesh.name = 'aquarium-fish-' + id;
  mesh.userData.noMerge = true;
  mesh.rotation.order = 'YXZ';
  mesh.raycast = () => {};
  const length = fishLength[f.shape] || 1.36;
  function animate(tail, effort, feeding, moon) {
    const u = mesh.material.uniforms;
    u.pulse.value = tail; u.effort.value = effort;
    u.nibble.value = feeding ? .5 + .5*Math.sin(tail*2.15) : 0;
    u.water.value = moon ? 1 : 0;
  }
  function dispose() {
    mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose();
  }
  return { mesh, length, animate, dispose };
}
