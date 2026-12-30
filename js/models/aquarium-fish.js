// 共享钓鱼图鉴的配色和轮廓。尾鳍、翼膜、胸鳍及嘴部在同一鱼体网格上摆动。
import { THREE } from '../core/kit.js';
import { FISH } from '../shared/fish-catalog.js';
import { AquariumSculpt } from './aquarium-sculpt.js';

const species = new Map(FISH.map(f => [f.id, f]));
const SIDES = [-1,1], INK = '#302544', MILK = '#fff8dc';
const FIN = 1, WING = 2, MOUTH = 3, LIGHT = 4, LURE = 5;
const fishLength = { ray:1.58, puffer:1.14 };

function face(mesh, x, y, z, r, smile, lips) {
  for (const side of SIDES) {
    mesh.oval('#fff7e5',x,y,z*side,r*1.15,r*1.21,r*.48,0,10);
    mesh.oval(INK,x+.017,y,(z+.018)*side,r*.91,r,r*.46,0,10);
    mesh.oval('#ffffff',x+.034,y+.026,(z+.047)*side,.018,.018,.014,0,6,LIGHT);
    mesh.oval('#ff9b8e',x-.075,y-.104,(z+.003)*side,.051,.023,.023,-.12,7);
  }
  if (!lips) return;
  mesh.oval(smile,lips,-.043,0,.048,.028,.054,0,8,MOUTH);
  mesh.oval('#ffdcc3',lips-.009,-.071,0,.039,.018,.044,0,8,MOUTH);
}

function tail(mesh, data, x, size) {
  for (const sign of SIDES) {
    const h = size * sign;
    mesh.leaf(data.fin, data.belly || MILK, [
      [x,0,0,.001,.047*size,0],
      [x-.116*size,.046*h,0,.024,.066*h,0],
      [x-.242*size,.137*h,0,.059,.074*h,0],
      [x-.329*size,.233*h,0,.035,.04*h,0],
      [x-.346*size,.273*h,0,.003,.003,0],
    ]);
  }
}

function fins(mesh, data, x, z) {
  for (const side of SIDES) {
    const edge = side * z;
    mesh.leaf(data.fin, MILK, [
      [x,-.014,edge-.034*side,.003,.018,0,0,FIN],
      [x-.061,-.055,edge+.024*side,.029,.073,0,.008*side,FIN+.23],
      [x-.142,-.093,edge+.068*side,.018,.061,0,.013*side,FIN+.61],
      [x-.211,-.124,edge+.122*side,.002,.004,0,0,FIN+.97],
    ],FIN);
  }
}

function pattern(mesh, f, side) {
  const z = side*.172;
  if (f.patch) {
    mesh.oval(f.patch,.14,.084,z,.133,.108,.021,.31);
    mesh.oval(f.patch,-.228,.029,z*.86,.113,.123,.022,-.32);
    mesh.oval(f.patch2,-.036,-.071,z,.071,.061,.016,-.23);
    mesh.oval(f.patch,.363,.162,z*.54,.082,.045,.043);
  }
  if (f.petal) {
    for (let i=0;i<5;i++) {
      const a = Math.PI*2*i/5;
      mesh.oval(f.petal,-.082+.067*Math.cos(a),.028+.067*Math.sin(a),z,.052,.029,.018,a);
    }
    mesh.oval('#ffbc55',-.082,.028,z+.01*side,.032,.032,.021);
  }
  if (f.flake) {
    for (let i=0;i<3;i++) mesh.oval('#90c3ff',-.087,.035,z,.133,.015,.014,i*Math.PI/3);
    mesh.oval('#ffffff',-.087,.035,z+.011*side,.037,.037,.017,0,6,LIGHT);
  }
  if (f.fest==='summer') {
    for (const x of [-.115,.005,.124]) mesh.oval('#634056',x,-.108,side*.142,.013,.026,.014,-.31);
  }
  if (f.whisker || f.patch) mesh.tube(f.whisker?'#8a5141':f.fin,[
    [.477,-.031,.052*side,.015],[.582,-.06,.105*side,.013],[.647,-.119,.16*side,.008],[.691,-.126,.17*side,.002],
  ],5);
  if (f.shape==='lantern') {
    for (let i=0;i<4;i++) mesh.oval(f.lamp,.1-i*.113,.004,z*(1-.047*i),.028,.027,.021,0,6,LIGHT);
  }
}

function streamFish(mesh, f) {
  const width = f.id==='silver' ? .88 : 1;
  const profile = [
    [-.51,.062,.035,-.019],[-.38,.107,.084,-.012],[-.29,.173,.125,.004],[-.23,.214,.15,.009],
    [-.174,.236,.161,.012],[-.11,.253,.179,.015],[-.055,.26,.179,.012],[.005,.26,.18,.01],
    [.065,.256,.18,.009],[.124,.25,.176,.006],[.191,.238,.168,.003],[.226,.227,.159,.003],
    [.294,.214,.145,.003],[.388,.183,.122,.007],[.484,.122,.078,0],[.528,.03,.014,0],
  ];
  let prev = null;
  const n = mesh.low ? 10 : 16;
  for (let j=0;j<profile.length;j++) {
    const [x,h,d,y] = profile[j], ring = [];
    for (let i=0;i<n;i++) {
      const a = Math.PI*2*i/n, v = Math.cos(a);
      let tone = v < -.49 ? f.belly || MILK : f.color;
      if (f.stripe && (j===4 || j===8 || (j===11 && f.fest==='summer')) && v>-.5) tone=f.stripe;
      if (f.glow && v>.88) tone=MILK;
      ring.push(mesh.point(x,y+v*h*width,Math.sin(a)*d,tone));
    }
    if (prev) mesh.strip(prev,ring,true);
    prev = ring;
  }
  mesh.oval(f.color,.486,0,0,.051,.104,.077);
  tail(mesh,f,-.45,f.id==='blue'?1.26:1);
  mesh.leaf(f.fin,MILK,[
    [.101,.175,0,.145,.002,0],[-.042,.269*width,0,.184,.001,0],
    [-.101,.337*width,0,.126,.002,0],[-.243,.384*width,0,.002,.003,0],
  ]);
  for (const side of SIDES) pattern(mesh, f, side);
  fins(mesh,f,.139,.177);
  face(mesh,.332,.062,.13,.069,'#ed866c',.518);
  if (f.shape!=='lantern') return;
  mesh.tube(f.fin,[[.212,.204,0,.018],[.294,.36,0,.017],[.427,.441,0,.014],[.56,.415,0,.014],[.608,.352,0,.016]],6,LURE);
  mesh.oval(f.lamp,.608,.325,0,.083,.089,.078,0,10,LURE);
  mesh.oval(MILK,.625,.357,.043,.041,.037,.031,0,7,LURE);
}

function puffer(mesh,f) {
  mesh.oval(f.color,0,0,0,.359,.336,.29,0,16);
  mesh.oval(f.belly,0,-.135,0,.321,.219,.275,0,14);
  tail(mesh,f,-.281,.72);
  if (f.smooth) {
    for (const x of [-.19,0,.19]) mesh.oval(f.fin,x,.013,0,.026,.34-Math.abs(x)*.22,.296-Math.abs(x)*.17);
    mesh.tube(f.stem,[[0,.278,0,.034],[-.019,.375,0,.031],[-.093,.437,0,.014]]);
    mesh.oval('#a2bb61',.077,.381,0,.121,.039,.051,.21);
  } else {
    for (let i=0;i<5;i++) {
      const a = .76+i*.49, x = Math.cos(a), y = Math.sin(a);
      mesh.tube(f.fin,[[x*.294,y*.27,0,.056],[x*.357,y*.342,0,.034],[x*.401,y*.393,0,.003]],6);
    }
    for (const sign of SIDES) {
      for (const [x,y,z] of [[-.17,.059,.247],[-.097,.178,.23],[-.049,.053,.292]]) {
        mesh.oval(f.fin,x,y,z*sign,.034,.034,.025);
      }
    }
  }
  fins(mesh,f,.033,.282);
  face(mesh,.212,.067,.222,.075,'#e47c59',.354);
}

function moonRay(mesh,f) {
  mesh.oval(f.color,.047,0,0,.47,.127,.353,0,14);
  mesh.oval('#fff9ea',.061,-.066,0,.417,.087,.314,0,12);
  for (const side of SIDES) {
    const ribbon = [];
    for (let i=0;i<=10;i++) {
      const u=i/10, z=side*(.15+.78*u), x=.048-.541*u*u;
      const y=.036 + .104*u*u, w=.357*Math.pow(1-u,.72)+.012;
      ribbon.push([x-.063*u,y,z,w,.013,0,.008]);
      if (i>1 && i<9 && i%2===0) mesh.oval(MILK,x-.063*u,y+.013,z,.043,.019,.039,0,6,WING);
    }
    mesh.leaf(f.fin,MILK,ribbon,WING);
    mesh.tube(f.color,[[.389,0,side*.12,.057],[.507,.013,side*.128,.041],[.569,.065,side*.144,.014]]);
  }
  mesh.tube(f.fin,[[-.25,0,0,.047],[-.476,0,0,.03],[-.735,.026,0,.02],[-.982,.086,0,.007]]);
  mesh.oval('#9bf3ff',-.979,.085,0,.052,.052,.045,0,8,LIGHT);
  face(mesh,.33,.089,.148,.056,f.fin,0);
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
        float tail = smoothstep(.04,.8,-p.x);
        p.z += tail*(.15+effort*.123)*sin(pulse+p.x*2.3);
        p.x += tail*.042*cos(pulse*2.+p.x);
        p.y += tail*.025*cos(pulse+p.x);
        if (joint>=1. && joint<2.) p.z += sign(p.z)*.077*(joint-1.)*cos(pulse*1.32);
        if (joint==2.) p.y += pow(abs(p.z),1.7)*.24*sin(pulse*.64-abs(p.z)*3.);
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
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        float shine=clamp(dot(N,normalize(vec3(.25,.85,.8))),0.,1.);
        float rim=pow(1.-abs(N.z),2.7);
        vec3 color=skin*(.76+.264*shine+glow*.12);
        color+=vec3(.15,.17,.17)*pow(shine,16.)+rim*vec3(.1,.17,.17);
        color*=mix(vec3(1.),vec3(.93,.91,1.),water);
        color+=glow*vec3(.14,.18,.28)+lamp*(.25+.05*sin(pulse))*vec3(1.,.84,.57);
        gl_FragColor=vec4(pow(max(vec3(0.),color),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function createAquariumFish(id, low = false) {
  const f = species.get(id), shape = new AquariumSculpt(low);
  if (f.shape==='ray') moonRay(shape,f);
  else if (f.shape==='puffer') puffer(shape,f);
  else streamFish(shape,f);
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
