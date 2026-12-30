// 水馆以沙纹、岩台、海草和珊瑚围出三处游泳空间。前后景各自保留真实深度。
import { THREE } from '../core/kit.js';
import { AquariumSculpt } from './aquarium-sculpt.js';

const PALETTES = {
  sunlit: { sand:'#f2d69c', shelf:'#8fcabc', shadow:'#438b8d', light:'#93ccac', grass:'#42a480', tip:'#d2ef87', coral:'#ffa37a', bud:'#ffead1', pearl:'#ffffea' },
  reef: { sand:'#f8caa6', shelf:'#7cafd0', shadow:'#46548b', light:'#928cbd', grass:'#25899a', tip:'#67edbc', coral:'#f46075', bud:'#ffbf9d', pearl:'#fde0ee' },
  moon: { sand:'#6964ad', shelf:'#384485', shadow:'#212553', light:'#5a64aa', grass:'#2a558d', tip:'#58ebec', coral:'#b17bee', bud:'#ffd8ff', pearl:'#99ffff' },
};
const SIDES = [-1,1], TAU = Math.PI*2;

function seabed(g, palette, moon) {
  let prev;
  const slope = moon ? .38 : .18;
  for (let row=0;row<=16;row++) {
    const points = [], z = -8 + row*.74;
    for (let i=0;i<=56;i++) {
      const x = (i-28)*.61;
      const r = Math.cos(.71*x + .55*z);
      const y = -3.31 - .157*z + .11*Math.sin(x*.89 - .6*z) + r*slope + Math.pow(Math.abs(x)/9,2)*.49;
      points.push(g.point(x,y,z,row<4 ? palette.shelf : palette.sand));
    }
    if (prev) g.strip(prev,points);
    prev = points;
  }
}

function reeds(g,p,x,y,z,height,side,count) {
  for (let i=0;i<count;i++) {
    const bend = i/(count-1) - .5, rows=[];
    const h = height*(.68+.31*Math.cos(bend*3.85))*(i%2 ? .94 : 1.1);
    const color = i%2 ? p.grass : p.light;
    for (let k=0;k<=8;k++) {
      const u=k/8, w=(.002+Math.pow(Math.sin(u*Math.PI),.68))*.067*h;
      const dx=h*(u*bend*.83+.083*Math.sin(8*u+i+.6)*u);
      rows.push([x+side*(dx+bend*.16),y+u*h,z+.101*Math.cos(i*4+u*1.72),w,0,w*Math.cos(i+.9),.046,u*u*h]);
    }
    g.leaf(color,p.tip,rows);
  }
}

function antler(g,p,x,y,z,h,side,n=4) {
  const r = h*.067;
  const branch = (ax,ay,az,dx,dy,k) => {
    const stem = [];
    for (let i=0;i<=4;i++) {
      const t=i*.25;
      stem.push([ax+dx*(t+.11*Math.sin(t*Math.PI)),ay+dy*t,az+.062*Math.sin(t*4),r*k*(1-.42*t),i===4?p.bud:p.coral]);
    }
    g.tube(p.coral,stem,6);
    g.oval(p.bud,ax+dx,ay+dy,az-.047,r*k*.62,r*k*.83,r*k*.62,0,6,-1);
  };
  branch(x,y,z,side*h*.14,h,1);
  for (let i=0;i<n;i++) {
    const sign=i%2 ? side : -side;
    const cx=x+side*h*(.02+.018*i), cy=y+h*(.15+.142*i), cz=z+(i%2 ? -.043 : .09);
    const dx=sign*h*(.31-.022*i+.047*Math.cos(i*3.1+x)), dy=h*(.18+.068*Math.sin(i*3.1+z));
    branch(cx,cy,cz,dx,dy,.8);
    branch(cx+dx,cy+dy,cz-.038,-sign*.04*h,.191*h,.71);
    branch(cx+dx*.62,cy+dy*.53,cz+.019,sign*.026*h,.194*h,.61);
  }
}

function fan(g,p,x,y,z,s,side) {
  const color=p.coral;
  for (let i=-4;i<=4;i++) {
    const a=i*.234+.146*side, h=(.83+.17*Math.cos(i*1.72))*s;
    const dx=Math.sin(a)*h, dy=Math.cos(a)*h;
    const twig=(x0,y0,x1,y1,r) => {
      const bendX=x+(x0*.56+x1*.44)*s;
      g.tube(color,[[x+x0*s,y+y0*s,z,r],[bendX,y+(y0*.44+y1*.56)*s,z+.056,r*.8],
        [x+x1*s,y+y1*s,z+.017,r*.54,p.bud]],5);
      g.oval(p.bud,x+x1*s,y+y1*s,z+.017,r*.63,r*.65,r*.63,0,6,-1);
    };
    const cx=dx/s,cy=dy/s;
    twig(0,0,cx,cy,.056*s);
    for (let j=1;j<4;j++) {
      const ratio=.29+j*.14, sideJ=j%2===0 ? 1 : -1;
      twig(cx*ratio,cy*ratio,cx*(ratio+.15)+sideJ*.132,cy*(ratio+.15)+.056,.023*s);
    }
  }
}

function reefShelf(g,p,x,y,z,s,side) {
  g.oval(p.shadow,x,y,z,1.18*s,.495*s,.75*s,.12*side,10);
  g.oval(p.light,x+.12*side*s,y+.277*s,z-.1,.935*s,.249*s,.73*s,.085*side,9);
  g.oval(p.shadow,x-.71*side*s,y-.092*s,z+.28,.52*s,.38*s,.49*s,.3*side);
  g.oval(p.grass,x+.39*side*s,y+.37*s,z-.09,.554*s,.17*s,.55*s,.045*side);
}

function anemone(g,p,x,y,z,s) {
  for (let i=0;i<5;i++) {
    const bend = (i-2)*.176, h = s*(.49+.319*Math.sin(i*2.9+1.5));
    const cx=x+bend*s,cz=z+.192*s*Math.cos(i*4.1);
    g.tube(p.coral,[[cx,y,cz,.081*s],[cx+bend*.4*s,y+.63*h,cz,.104*s],[cx+bend*.44*s,y+h,cz,.127*s,p.bud]],8);
    g.oval(p.shadow,cx+bend*.44*s,y+h-.018,cz,.096*s,.036,.099*s,0,7);
  }
}

function scallop(g,p,x,y,z,s) {
  g.oval(p.coral,x,y,z,.57*s,.134*s,.392*s);
  for (let i=-4;i<=4;i++) {
    const angle = -i*.256;
    const dx=Math.sin(-angle)*s*.384,dy=Math.cos(angle)*s*.381;
    g.oval(i%2?p.bud:p.pearl,x+dx,y+dy,z-.176*s,.128*s,.365*s,.091*s,angle,8);
    g.oval(p.bud,x+dx*1.22,y+.053*s,z+.281*s*Math.cos(angle),.121*s,.086*s,.126*s,angle);
  }
  g.oval(p.pearl,x,y+.24*s,z,.221*s,.218*s,.221*s,0,12,-1);
  g.oval('#ffffff',x-.083*s,y+.334*s,z+.166*s,.047*s,.041*s,.042*s,0,8,-1);
}

function starfish(g,p,x,y,z,s,angle) {
  for (let i=0;i<5;i++) {
    const a=angle+i*TAU/5, dx=Math.cos(a)*s,dy=Math.sin(a)*s;
    g.oval(p.coral,x+dx*.33,y+dy*.27,z+dy*.16,.392*s,.128*s,.126*s,a,8);
    g.oval(p.bud,x+dx*.39,y+dy*.34,z+dy*.16+.091*s,.047*s,.047*s,.044*s,0,6);
  }
  g.oval(p.bud,x,y,z+.06*s,.128*s);
}

function moonGate(g,p) {
  const arch=[];
  for (let i=0;i<=18;i++) {
    const a=-.17+i*.194, x=2.13+2.67*Math.cos(a),y=-2.91+3.57*Math.sin(a);
    arch.push([x,y,-5.2,.46+.056*Math.sin(a*4),p.shadow]);
    if (i%2===0) g.oval(p.light,x,y,-5.12,.58,.56,.49,a,7);
  }
  g.tube(p.shadow,arch,8);
  for (let i=0;i<7;i++) {
    const a=.62+i*.362;
    g.oval(p.pearl,2.13+2.64*Math.cos(a),-2.91+3.51*Math.sin(a),-4.69,.078,.078,.074,0,7,-1);
  }
}

function gardenGeometry(habitat,low) {
  const p=PALETTES[habitat], moon=habitat==='moon', reef=habitat==='reef';
  const g=new AquariumSculpt(low);
  seabed(g,p,moon);
  if (moon) moonGate(g,p);
  for (const side of SIDES) {
    const right=side>0;
    const shelfY=right ? -2.81 : -2.52, x=side*(right ? 5.26 : 5.58);
    reefShelf(g,p,x,shelfY,.28,1.5,side);
    reefShelf(g,p,side*6.82,right?-1.88:-1.46,-1.4,1.53,-side);
    reefShelf(g,p,side*(right?6.48:5.51),right?-1.88:-1.53,-5.7,1.78,side);
    const height=moon ? (right?3.83:2.55) : reef ? (right?2.55:3.81) : right?4.34:3.27;
    reeds(g,p,x+side*.72,shelfY+.36,.13,height,side,right?6:8);
    reeds(g,p,side*(right?6.7:5.95),-1.56,-5.47,right?2.51:2.07,side,5);
    if (!right || !moon) reeds(g,p,side*(right?3.29:4.69),-3.22,-2.97,right?1.59:1.92,side,5);
    if (reef && right) fan(g,p,x-side*.24,shelfY+.25,.67,2.67,side);
    else antler(g,p,x-side*.63,shelfY+.25,.62,reef?2.25:right?1.38:1.63,-side,right?3:4);
    const accent={...p,coral:moon?'#55ced3':reef?'#ffb04c':'#eba96f',bud:moon?'#a7fffb':'#ffe7a6'};
    if (moon && !right) fan(g,accent,x+.045,shelfY+.22,.29,2.37,side);
    else antler(g,accent,x+side*.39,shelfY+.31,.73,reef?1.72:1.14,side,3);
    if (reef && !right) antler(g,p,-5.24,-1.46,-5.21,2.29,-side,5);
    anemone(g,accent,x-.08*side,shelfY+.28,.98,right ? .81 : 1.16);
    reeds(g,p,x-side*.67,shelfY-.09,1.05,right?1.06:1.66,side,5);
    reefShelf(g,p,side*6.15,-3.65,2.28,2.1,side);
    reeds(g,p,side*4.76,-3.58,2.64,right?1.72:1.28,side,6);
    for (let i=0;i<7;i++) {
      const size=.113+.044*(i%3);
      g.oval(i%2 ? p.light : p.shelf,side*(2.51+.191*i),-3.07+.127*Math.cos(i*2.65),.23+i*.086,size*1.6,size,size);
    }
  }
  const shellRock=moon?p.light:p.shelf;
  g.oval(shellRock,-2.91,-3.21,.67,.69,.214,.431,.016,10);
  g.oval(shellRock,3.55,-3.22,.98,.816,.319,.39,.165,9);
  for (let i=0;i<18;i++) {
    const side=i%2===0 ? -1 : 1, radius=.056+.04*Math.cos(i*4.1);
    g.oval(i%3===0 ? shellRock : p.bud,side*(3.22+.74*Math.sin(i*1.56)),-3.442+.049*Math.sin(i*2),1.67+.238*Math.cos(i*5.8),
      radius*1.67,radius,radius*1.27,.25*i,6);
  }
  scallop(g,p,-2.91,-3.04,.66,1.13);
  starfish(g,p,3.55,-2.98,1.14,.78,.35);
  starfish(g,p,-3.77,-2.45,.91,.52,.72);
  if (reef) anemone(g,p,2.58,-3.12,.41,.81);
  return g.finish();
}

export function createTankGarden(habitat) {
  const p=PALETTES[habitat] || PALETTES.sunlit, g=new AquariumSculpt(true);
  // 旧摆件里的四根茎和中央石座沿用原尺寸，叶片只向外展开。
  for (const [x,h] of [[-.62,.50],[-.48,.36],[.56,.56],[.68,.34]]) {
    const n=h>.4 ? 7 : 5;
    for (let i=0;i<n;i++) {
      const y=.471+.88*h*i/n,dx=(i%2 ? -1 : 1)*(.086+.021*Math.cos(i*4.2));
      g.leaf(i%2===0 ? p.grass : p.light,p.tip,[
        [x,y,-.104,0,.007,0,.005,0],
        [x+dx*.52,y+.061,-.09,.026,.001,.012,.009,.058],
        [x+dx*.94,y+.098,-.087,.025,0,.009,.006,.09],
        [x+dx,y+.132,-.085,.002,0,0,.002,.122],
      ]);
    }
    g.oval(p.bud,x,.467+h,-.1,.03,.039,.033,0,6,-1);
  }
  scallop(g,p,-.041,.612,-.104,.173);
  starfish(g,p,.016,.539,.044,.096,.09);
  for (let i=0;i<14;i++) {
    const size=.031+.014*Math.cos(i*2.63);
    const x=(i%2===0 ? -.43 : .47)+.235*Math.sin(i*2.27);
    g.oval(i%3===0 ? p.bud : p.light,x,.467,.118+Math.cos(i*1.71)*.087,size*1.44,size*.69,size,.33*i,6);
  }
  const garden=gardenModel(habitat,g.finish());
  garden.mesh.name='aquarium-personal-garden';
  garden.mesh.geometry.userData.shared=garden.mesh.material.userData.shared=true;
  return garden;
}

export function createAquariumGarden(habitat,low) {
  return gardenModel(habitat,gardenGeometry(habitat,low));
}

function gardenModel(habitat,geometry) {
  const material = new THREE.ShaderMaterial({
    side:THREE.DoubleSide,toneMapped:false,
    uniforms:{ time:{value:0}, moon:{value:habitat==='moon'?1:0}, fog:{value:new THREE.Color(habitat==='moon'?'#344989':habitat==='reef'?'#2a93ae':'#67c9bf')} },
    vertexShader:`
      uniform float time;
      attribute vec3 tint; attribute float joint;
      varying vec3 color,n,p; varying float light;
      void main(){
        p=position;
        p.x += max(joint,0.)*(.078*sin(time*1.28+p.z+p.x*1.31)+.034*cos(time*2.+p.y*1.7));
        n=normalize(normalMatrix*normal); color=tint; light=max(0.,-joint);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float time,moon; uniform vec3 fog;
      varying vec3 color,n,p; varying float light;
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        float shine=clamp(dot(N,normalize(vec3(-.36,.87,.45))),0.,1.);
        vec2 a=vec2(p.x,p.z+p.y*.42);
        a+=vec2(.22*cos(time*.32+a.y*2.+a.x),.33*sin(a.x*1.54+time*.21));
        float wave=sin(a.x*2.06+time*.65+sin(a.y*2.31))+.96*sin(a.y*3.29+cos(time*.64+a.x*1.72));
        float caustic=pow(1.-smoothstep(.01,.24,abs(wave)),1.6);
        vec3 lit=color*(.66+.32*shine+.046*cos(wave)+.043*sin(a.x+a.y*1.8));
        lit += vec3(.124,.128,.143)*shine*caustic + light*mix(.054,.21,moon);
        float ground=1.-smoothstep(-3.2,-2.6,p.y);
        float side=1.-smoothstep(1.35,5.5,abs(p.x));
        lit*=1.-ground*(1.-side)*.16;
        float nearV=1.-.43*smoothstep(1.65,3.15,p.z);
        vec3 tone=pow(max(vec3(0.),lit*nearV),vec3(2.2));
        gl_FragColor=vec4(mix(tone,fog,.67*smoothstep(1.1,7.5,-p.z)),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='aquarium-garden-'+habitat;
  return { mesh, update(time,aspect=1.64) {material.uniforms.time.value=time;mesh.scale.x=aspect/1.64;},
    dispose(){ mesh.removeFromParent(); mesh.geometry.dispose(); material.dispose(); } };
}
