import { THREE } from '../core/kit.js';

// 薄地台照相时不启用全局阴影贴图。沿图标的主光方向把每件家具的部件投到地面，再做柔边。
export function roomFloor(room, furniture) {
  const { width: w, depth: d } = room;
  const g = new THREE.ShapeGeometry(room.footprint, 6);
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i)/w + .5, pos.getY(i)/d + .5);
  const map = floorTexture(room, furniture);
  const material = new THREE.MeshLambertMaterial(map ? { map } : { color: room.grass || room.wood });
  const mesh = new THREE.Mesh(g, material);
  mesh.rotation.x = -Math.PI/2;
  return mesh;
}

function floorTexture(room, furniture) {
  if (typeof document === 'undefined') return null;
  const { width: w, depth: d } = room;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx?.drawImage || !ctx.setTransform || !ctx.createLinearGradient) return null;
  ctx.setTransform(512/w,0,0,512/d,256,256);
  ctx.fillStyle = room.grass || room.wood;
  ctx.fillRect(-w/2,-d/2,w,d);
  if (room.grass) garden(ctx, room);
  else boards(ctx, room);
  groundShadows(ctx, furniture, w, d);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function boards(ctx, { id, width: w, depth: d, window: x }) {
  const tiled = id === 'sweet_kitchen' || id === 'bubble_bath';
  const step = w / (tiled ? 8 : 12);
  const len = tiled ? step : step * 4.7;
  for (let row = 0; row * step < d; row++) {
    const z = row * step - d/2, phase = tiled ? 0 : (row * .42 % 1) * len;
    for (let i = 0; i*len < w + phase; i++) {
      ctx.fillStyle = (row+i)%2 ? '#fffbe769' : '#ffefd224';
      ctx.fillRect(i*len-w/2-phase+.01,z+.01,len-.02,step-.02);
    }
  }
  // 沿墙根的环境暗部与从窗格投进来的日光。
  for (const [x2,z2] of [[.14*w,0],[0,.22*d]]) {
    const shade = ctx.createLinearGradient(-w/2,-d/2,x2-w/2,z2-d/2);
    shade.addColorStop(0,'#773e4270'); shade.addColorStop(1,'#773e4200');
    ctx.fillStyle=shade; ctx.fillRect(-w/2,-d/2,w,d);
  }
  ctx.save();
  ctx.translate(x-.25,0);
  ctx.transform(1,0,-.38,1,0,0);
  ctx.fillStyle = id === 'dream_bedroom' ? '#e3d9ff36' : '#fffdc951';
  for (const dx of [-1,0]) for (const z of [-.83,.2]) ctx.fillRect(dx+.04,z,.92,.94);
  ctx.restore();
}

function garden(ctx, { id, width: w, depth: d }) {
  const paths = {
    morning_porch: [[.27,.46],[.24,.35],[.19,.23],[.11,.12],[0,-.03],[-.08,-.17]],
    bird_post: [[-.47,.03],[-.36,.1],[-.26,.18],[-.16,.23],[-.04,.26],[.08,.24],[.19,.17],[.31,.1],[.43,.06]],
    forest_picnic: [[.11,.46],[.23,.43],[.32,.34],[.37,.23],[.4,.11],[.37,0]],
    garden_tea: [[-.06,.47],[0,.35],[-.015,.24],[-.06,.12],[-.13,.02],[-.2,-.06],[-.23,-.19],[-.24,-.31],[-.26,-.44]],
  };
  // 草皮边缘与踏石采用固定笔触，缩成卡片后仍能辨认花径走向。
  ctx.save();
  ctx.scale(w,d);
  const fade = ctx.createRadialGradient(-.14,-.08,.1,0,0,.64);
  fade.addColorStop(0,'#fdff8940'); fade.addColorStop(.68,'#99ba5630'); fade.addColorStop(1,'#36775088');
  ctx.fillStyle=fade; ctx.fillRect(-.5,-.5,1,1);
  for(let i=0;i<172;i++) {
    const x = (i * .5673 % 1)-.5, z = (i*i * .41621 % 1)-.5;
    ctx.fillStyle = i%3 ? '#d9f4acb8' : '#4d966b6b';
    ctx.beginPath(); ctx.ellipse(x,z,.004,.010,i%2 ? .65 : -.45,0,Math.PI*2);ctx.fill();
  }
  paths[id].forEach(([x,z],i) => {
    ctx.save(); ctx.translate(x,z); ctx.rotate(Math.sin(i*2.3)*.33);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-.054,-.047,.108,.094,.028);
    else ctx.ellipse(0,0,.054,.047,0,0,Math.PI*2);
    ctx.fillStyle = i%2 ? '#ffe1af' : '#fff0d2'; ctx.fill();
    ctx.strokeStyle='#b8946366';ctx.lineWidth=.005;ctx.stroke();ctx.restore();
  });
  ctx.restore();
}

function groundShadows(ctx, furniture, w, d) {
  const mask = document.createElement('canvas');
  mask.width = mask.height = 512;
  const sh = mask.getContext('2d');
  sh.setTransform(512/w,0,0,512/d,256,256);
  sh.fillStyle = '#593743';
  for (const item of furniture) {
    item.traverseVisible(node => {
      if (!node.isMesh || !node.geometry || node.material?.transparent) return;
      shadowOutline(sh,projectedCorners(node));
    });
    const box = new THREE.Box3().setFromObject(item);
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    ctx.save();ctx.translate(c.x,c.z);ctx.scale(size.x*.76,size.z*.79);
    const contact = ctx.createRadialGradient(0,0,.1,0,0,1);
    contact.addColorStop(0,'#5d3a4577');contact.addColorStop(1,'#5d3a4500');
    ctx.fillStyle=contact;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  ctx.save(); ctx.resetTransform(); ctx.filter='blur(5px)';ctx.globalAlpha=.20;
  ctx.drawImage(mask,0,0);ctx.restore();
}

function projectedCorners(node) {
  const g = node.geometry, points = [], p = new THREE.Vector3();
  const project = () => {
    p.applyMatrix4(node.matrixWorld);
    points.push([p.x+p.y*.24,p.z-p.y*.29]);
  };
  if (/Cylinder/.test(g.type)) {
    for (let i=0; i<g.attributes.position.count; i++) {
      p.fromBufferAttribute(g.attributes.position,i);
      project();
    }
    return points;
  }
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  for (const x of [min.x,max.x]) for (const z of [min.z,max.z]) for (const y of [min.y,max.y]) {
    p.set(x,y,z);
    project();
  }
  return points;
}

function shadowOutline(ctx, points) {
  const edge = [];
  points.sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
  function side() {
    const start = edge.length;
    for (const p of points) {
      while (edge.length >= start + 2) {
        const a = edge.at(-2), b = edge.at(-1);
        if ((b[0]-a[0])*(p[1]-a[1]) > (b[1]-a[1])*(p[0]-a[0])) break;
        edge.pop();
      }
      edge.push(p);
    }
    edge.pop();
  }
  side(); points.reverse(); side();
  ctx.beginPath();
  for (const [x,z] of edge) ctx.lineTo(x,z);
  ctx.closePath(); ctx.fill();
}
