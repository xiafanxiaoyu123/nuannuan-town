import { THREE, mergeGeometries } from '../core/kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const IVORY = '#fff4d8', GOLD = '#f7bd64', TAU = Math.PI*2;

// 窗格、木边和草叶只用于这张预览。烘成一个临时网格，不把九套配色写入小镇材质缓存。
export function roomStage(room) {
  const parts = [];
  function place(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)).setPosition(x,y,z));
    const tone = new THREE.Color(color), count = g.attributes.position.count, values = new Float32Array(count*3);
    for (let i=0;i<count;i++) tone.toArray(values,i*3);
    g.setAttribute('color',new THREE.BufferAttribute(values,3));
    parts.push(g);
  }
  const block = (w,h,d,color,x,y,z,r=0,ry=0,rz=0) => {
    const geo = r ? new RoundedBoxGeometry(w,h,d,1,r) : new THREE.BoxGeometry(w,h,d);
    place(geo,color,x,y,z,0,ry,rz);
  };
  const bead = (x,y,z,rx,ry,rz,color,roll=0,turn=0) => {
    place(new THREE.SphereGeometry(1,10,6).scale(rx,ry,rz),color,x,y,z,0,turn,roll);
  };
  function slab(y, h, scale, color) {
    const bevel = Math.min(.018,h*.26);
    const geo = new THREE.ExtrudeGeometry(room.footprint,{ depth:h-bevel*2, bevelThickness:bevel, bevelSize:bevel,bevelSegments:2,curveSegments:6 });
    geo.scale(scale,scale,1);
    place(geo,color,0,y+bevel,0,-Math.PI/2);
  }
  const scale = room.width;
  slab(-.089*scale,.057*scale,.95,room.grass ? '#a37656' : '#9e6553');
  slab(-.057*scale,.037*scale,.985,IVORY);
  slab(-.044*scale,.017*scale,.993,room.grass ? '#88a35e' : room.accent);
  slab(-.029*scale,.0288*scale,1,room.grass ? '#6d9f5f' : '#cb875b');
  const shapes = { block, bead, place };
  if (room.grass) lawnBorder(room,shapes);
  else alcove(room,shapes);
  const merged = mergeGeometries(parts,false);
  for (const part of parts) part.dispose();
  const frame = new THREE.Mesh(merged,new THREE.MeshLambertMaterial({ vertexColors:true }));
  frame.name = 'showcase-base';
  return frame;
}

function alcove(room, shapes) {
  const { block } = shapes;
  const { width:w, depth:d, height:h, paper, panel, accent } = room;
  const x = -w/2+.12, z = -d/2+.12;
  const side = d*.62, mid = z+side/2, apron = h*.33;
  block(w-.16,h,.16,paper,0,h/2,z,.032);
  block(.16,h*.76,side,paper,x,h*.38,mid,.028);
  block(w-.15,apron,.07,panel,0,apron/2,z+.106);
  block(.08,apron,side,panel,x+.10,apron/2,mid);
  block(w-.11,.10,.22,accent,0,h,z,.032);
  block(.22,.10,side,accent,x,h*.76,mid,.032);
  block(.08,h*.75,.09,IVORY,x+.1,h*.38,z+.11,.01);
  block(w-.28,.036,.03,IVORY,0,h-.096,z+.092);
  block(.032,.036,side,IVORY,x+.09,h*.76-.096,mid);
  block(.15,h*.77,.13,accent,x,h*.385,z+side,.022);
  block(.12,h,.16,accent,w/2-.12,h*.5,z,.025);
  for (const y of [.065,apron]) {
    block(w-.15,.09,.1,IVORY,0,y,z+.143,.02);
    block(.105,.09,side,IVORY,x+.135,y,mid,.02);
  }
  for (let j=1;j<11;j++) block(.035,apron-.12,.03,IVORY,x+j*(w-.22)/11,apron*.5,z+.14);
  for (let j=1;j<6;j++) block(.03,apron-.1,.035,IVORY,x+.14,apron*.5,z+j*side/6);
  wallpaper(room,shapes,x+.081,z+.081,side);
  if (room.id === 'bubble_bath') porthole(shapes,room.window,h*.667,z+.13);
  else windowFrame(room,shapes,z+.13);
}

// 小花、星芒和泡泡是印在墙面的纹样。只铺窗外留白，避免与可放置家具混淆。
function wallpaper({ id, height:h, width:w, window:cx }, { place }, x,z,side) {
  const flower = id === 'cozy_living', bath = id === 'bubble_bath';
  const tone = id === 'dream_bedroom' ? '#fff2be' : bath ? '#ebfcfc' : flower ? '#f4c9a4' : '#f3d997';
  const notch = bath ? .84 : Math.min(w*.265,1.37)+.27;
  function mark(u,v,y,s,turn) {
    if (bath) {
      place(new THREE.RingGeometry(s*.72,s,14),tone,u,y,v,0,turn);
      return;
    }
    const motif = new THREE.Shape();
    const count = flower ? 10 : 8;
    for (let j=0;j<count;j++) {
      const radius = j%2 ? s*(flower ? .53 : .28) : s;
      const a = j*TAU/count;
      if (j) motif.lineTo(radius*Math.cos(a),radius*Math.sin(a));
      else motif.moveTo(radius,0);
    }
    place(new THREE.ShapeGeometry(motif),tone,u,y,v,0,turn);
  }
  for(let row=0;row<4;row++) {
    const y = h*(.435+row*.137), offset = row%2 ? .8 : .4;
    for (let col=0;col<10;col++) {
      const u = x+(col+offset)*(w-.36)/10;
      if (Math.abs(u-cx)>notch) mark(u,z,y,(row+col)%2 ? .047:.078,0);
    }
    if (row===3) continue;
    for(let col=0;col<4;col++) mark(x,z+(col+offset)*(side-.245)/4,y,(col+row)%2 ? .056:.086,Math.PI/2);
  }
}

function windowFrame(room, { block, bead, place }, z) {
  const { id, width:w, height:h, window:x, accent, panel } = room;
  const moon = id === 'dream_bedroom', curtains = moon || id==='cozy_living';
  const a = Math.min(w*.53,2.74), b = h*.45, y = h-b/2-.27;
  block(a+.21,b+.18,.105,accent,x,y,z,.054);
  block(a+.15,b+.14,.10,IVORY,x,y,z+.046,.04);
  const sky = moon ? '#5266a4' : curtains ? '#ffb480' : '#82c9ed';
  block(a,b,.06,sky,x,y,z+.087);
  bead(x+a*.265,y+b*.164,z+.12,.182,.182,.022,moon ? '#fff2ae' : '#ffdb7d');
  if(moon) bead(x+a*.295,y+b*.217,z+.134,.14,.14,.02,sky);
  for (const [dx,dy,scale] of [[-.31,.11,1],[.10,-.19,.62]]) {
    bead(x+a*dx,y+b*dy,z+.119,.34*scale,.082*scale,.024,moon?'#b8bfdf':'#fffefd');
    bead(x+a*dx-.04,y+b*dy+.052,z+.12,.14*scale,.12*scale,.024,moon?'#b8bfdf':'#fffefd');
  }
  const ridge = new THREE.Shape();
  ridge.moveTo(-a/2,-b/2);
  ridge.lineTo(-a/2,-b*.25);
  ridge.quadraticCurveTo(-a*.28,0,a*.04,-b*.32);
  ridge.quadraticCurveTo(a*.25,-b*.12,a*.5,-b*.16);
  ridge.lineTo(a*.5,-b*.5);
  place(new THREE.ShapeGeometry(ridge),moon?'#7e88c7':curtains?'#ef8e81':'#8dcba0',x,y,z+.125);
  for (const [dx,dy] of [[-.41,-.32],[-.29,-.26],[-.22,-.29],[.34,-.31],[.42,-.26]]) {
    const tree = new THREE.ConeGeometry(.094,.24,5).scale(1,1,.1);
    place(tree,moon?'#434881':curtains?'#d47471':'#64a489',x+a*dx,y+b*dy-.075,z+.135);
  }
  if(moon) for(const [dx,dy] of [[-.36,.23],[-.17,.28],[-.08,.17],[.09,.26],[.42,.15]]) {
    block(.056,.056,.012,IVORY,x+a*dx,y+b*dy,z+.143,0,0,.785);
  }
  block(a,.05,.07,IVORY,x,y-.06,z+.151,.016);
  block(.067,b,.068,IVORY,x,y,z+.15,.016);
  block(a+.29,.095,.29,IVORY,x,y-b/2-.065,z+.112,.029);
  if (curtains) {
    for (const sign of [-1,1]) {
      const at=x+sign*(a/2+.06);
      block(.20,b+.12,.11,accent,at,y,z+.17,.04);
      block(.22,b+.08,.12,panel,at-sign*.11,y,z+.20,.04,0,sign*.08);
      block(.32,.072,.14,GOLD,at-sign*.047,y-.19,z+.25,.02);
    }
  }
  for (let j=0;j<9;j++) {
    const tone = j%2 ? panel : accent;
    block((a+.29)/9+.015,.233,.14,tone,x+(j-4)*(a+.29)/9,y+b/2+.042,z+.177,.062);
  }
}

function porthole({ bead, place, block }, x,y,z) {
  place(new THREE.CylinderGeometry(.59,.59,.095,36),'#75bad6',x,y,z,Math.PI/2);
  place(new THREE.TorusGeometry(.60,.071,9,36),IVORY,x,y,z+.04);
  place(new THREE.TorusGeometry(.66,.024,6,36),GOLD,x,y,z+.053);
  bead(x+.21,y+.22,z+.055,.15,.15,.023,'#fff2ac');
  block(1.14,.055,.06,IVORY,x,y,z+.075,.02);
  block(.055,1.14,.06,IVORY,x,y,z+.075,.02);
  for(const [dx,dy,r] of [[.88,.37,.10],[.77,.13,.065],[1.06,.20,.05]]) {
    place(new THREE.TorusGeometry(r,.024,6,15),IVORY,x+dx,y+dy,z+.01);
  }
}

function lawnBorder({ id, width:w, depth:d, accent, places }, { block, bead }) {
  const corners = [[-.42,-.29],[-.31,-.40],[.33,-.42],[.43,-.28],[-.435,.15],[-.395,.34],[.365,.39],[.44,.24]];
  // 草甸在外缘略微隆起，踏石经过的入口留空。
  for (let i=0;i<14;i++) {
    if (id==='garden_tea' && i>=2 && i<=4) continue;
    const u=(i-6.5)*.063;
    bead(u*w,.014,-d*.441,w*.055,w*(.031+.014*Math.sin(i*4)),d*.039,i%2?'#85bb65':'#8fc476');
  }
  for (const [i,[u,v]] of corners.entries()) {
    if (id==='garden_tea' && v>.1 && u<0) continue;
    const x=u*w,z=v*d;
    for(let j=0;j<3;j++) {
      const a=j*TAU/3+i, size=w*(j===1?.029:.021);
      bead(x+Math.sin(a)*w*.02,.01,z+Math.cos(a)*w*.02,size,size*1.43,size*.71,j?'#76b865':'#4b9c73',.5,a);
    }
    const s=w*(i%3?.013:.017), y=s*3;
    for(let k=0;k<5;k++){
      const a=k*TAU/5;
      bead(x+Math.cos(a)*s,y+Math.sin(a)*s,z+.025,s*.84,s*.84,s*.79,i%3 ? IVORY:accent);
    }
    bead(x,y,z+.025+s*.48,s*.81,s*.81,s*.79,GOLD);
  }
  if (!places.hammock) return;
  // 原吊床的木柱从 0.68 起，底座补齐地桩和绷带，保留座布的离地高度。
  const [x,z,angle]=places.hammock;
  for(const sign of [-1,1]) {
    const dx = sign*.78;
    block(.121,.70,.121,'#b3855f',x+Math.cos(angle)*dx,.35,z-Math.sin(angle)*dx,.028,angle);
    block(.20,.095,.20,'#8b6244',x+Math.cos(angle)*dx,.05,z-Math.sin(angle)*dx,.028,angle);
    block(.045,.65,.045,IVORY,x+Math.cos(angle)*dx*.898,1.10,z-Math.sin(angle)*dx,.018,angle,-sign*.22);
  }
}
