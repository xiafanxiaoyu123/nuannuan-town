// 与房屋一同释放的整张木拼花。不进入地砖库存，玩家铺装始终在这一层上方。
import { THREE } from '../../core/kit.js';
import { seeded } from '../../core/util.js';

const BOARDS = ['#eabe95', '#edc199', '#f4d0a5', '#f5cea0', '#ffdaaf', '#f7d2a9'];
const INLAY = '#ae6249', LIGHT = '#fff1d0';

function timber(ctx, width, depth) {
  const rand = seeded(314);
  ctx.fillStyle = '#b87555';
  ctx.fillRect(0, 0, width, depth);
  for (let z = 0; z < depth; z++) {
    for (let x = (z * 1.75) % 5 - 5; x < width; x += 5) {
      ctx.fillStyle = BOARDS[Math.floor(rand() * BOARDS.length)];
      ctx.fillRect(x + .018, z + .02, 4.965, .96);
      ctx.fillStyle = '#ffeacd';
      ctx.fillRect(x + .02, z + .025, 4.96, .045);
      const knot = x + .8 + rand() * 2.8;
      ctx.fillStyle = '#a5614529';
      ctx.beginPath();
      ctx.ellipse(knot, z + .51, .18, .042, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#bb765242';
      ctx.lineWidth = .035;
      for (const side of [-1, 1]) {
        const y = z + .51 + side * .1;
        ctx.beginPath();
        ctx.moveTo(x + rand(), y);
        ctx.quadraticCurveTo(knot, y + side * .17, x + 5 - rand(), y);
        ctx.stroke();
      }
    }
  }
}

function frame(ctx, w, d, inset, size, color) {
  ctx.lineWidth = size;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.rect(inset, inset, w - inset * 2, d - inset * 2);
  ctx.stroke();
}

function rosette(ctx, x, z, scale) {
  ctx.save();
  ctx.translate(x, z);
  ctx.scale(scale, scale);
  const oval = (offset, rx, ry, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, offset, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  oval(0, 1, 1, LIGHT);
  oval(0, .943, .943, INLAY);
  oval(0, .9, .9, '#edb18c');
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 8);
    oval(.73, .048, .091, '#ba6653');
    ctx.rotate(Math.PI / 8);
    oval(.486, .152, .316, LIGHT);
    oval(.423, .074, .193, i % 2 ? '#e89980' : '#d88b63');
  }
  oval(0, .253, .253, INLAY);
  oval(0, .205, .205, '#ffdc8a');
  oval(0, .093, .093, LIGHT);
  ctx.restore();
}

function marquetry(ctx, w, d) {
  ctx.globalAlpha = .58;
  frame(ctx, w, d, .36, .72, '#bf7556');
  frame(ctx, w, d, .27, .08, LIGHT);
  frame(ctx, w, d, .74, .085, LIGHT);
  frame(ctx, w, d, .88, .075, INLAY);
  ctx.globalAlpha = .65;
  for (const x of [.83, w - .83]) for (const z of [.83, d - .83]) rosette(ctx, x, z, .53);
  ctx.globalAlpha = .46;
  rosette(ctx, w / 2, d / 2, 2.7);
}

export function roomFloor({ cols, rows, centerX, centerZ }) {
  const canvas = document.createElement('canvas');
  const density = 30;
  canvas.width = cols * density;
  canvas.height = rows * density;
  const ctx = canvas.getContext('2d');
  ctx.scale(density, density);
  timber(ctx, cols, rows);
  marquetry(ctx, cols, rows);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const wood = new THREE.MeshStandardMaterial({ map, roughness: .9 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(cols, rows), wood);
  floor.name = 'house-parquet';
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(centerX, .008, centerZ);
  floor.receiveShadow = true;
  return floor;
}
