import { THREE, cbox, cyl, sph, glow, mat } from '../core/kit.js';

// 一张手绘图集同时覆盖格缝、台面的围边和柜门。所有格子只按会独立移动的甲板分批绘制。
const SLOT = { tile: 0, plank: 1, carpet: 2, ice: 3, wood: 4, drawer: 5, crate: 6, island: 7, pass: 8, oven: 9, lane: 10 };
const lining = '#6746374a';
const cream = '#fffdf2b8';
function rectangle(x, y, w, h, radius, ctx, fill, stroke, width = 2) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function line(ctx, color, width, points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.stroke();
}

function flourish(ctx, x, y, scale, tone) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = tone;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.ellipse(0, 13, 6.5, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();
}

function floorPaint(ctx, slot, trim) {
  rectangle(2, 2, 124, 124, 6, ctx, null, '#643f2f20', 2);
  line(ctx, '#ffffff94', 2, [[5, 119], [5, 5], [122, 5]]);
  if (slot === 'ice') {
    for (const [x, y, size] of [[22, 76, 38], [30, 83, 18], [54, 112, 58], [78, 108, 27]]) {
      line(ctx, '#ffffffc7', 5, [[x, y], [x + size, y - size]]);
    }
  }
  if (slot === 'carpet') {
    line(ctx, '#ffcf6452', 2, [[64, 4], [124, 64], [64, 124], [4, 64], [64, 4]]);
    flourish(ctx, 64, 64, .72, '#ffe59c80');
  }
  if (slot === 'tile') {
    for (const x of [10, 118]) for (const y of [10, 118]) flourish(ctx, x, y, .38, trim + '52');
  }
  if (slot === 'plank') {
    for (const y of [43, 85]) {
      line(ctx, '#623d2a4a', 2, [[0, y], [128, y]]);
      line(ctx, '#fff4d6a0', 2, [[0, y+2], [128, y+2]]);
    }
    for (const x of [10, 118]) for (const y of [21, 64, 106]) rectangle(x-2, y-2, 4, 4, 2, ctx, '#69412b7a');
  }
}

function cabinetPaint(ctx, slot, trim) {
  if (slot === 'drawer') {
    rectangle(3, 4, 122, 120, 7, ctx, '#ffede236', '#69383c70', 4);
    rectangle(10, 11, 108, 106, 5, ctx, '#fffffa23', cream);
    rectangle(36, 25, 56, 16, 7, ctx, '#8543378a');
    rectangle(36, 20, 56, 14, 6, ctx, '#efb955', '#fff4c5', 3);
    flourish(ctx, 64, 78, .91, '#fff4d66e');
  }
  if (slot === 'crate') {
    rectangle(4, 4, 120, 120, 4, ctx, '#6b2f0f16', '#7e482f68', 5);
    for (const y of [20, 50, 82, 108]) line(ctx, '#ffdf998e', 4, [[2, y], [126, y]]);
    rectangle(26, 25, 76, 33, 12, ctx, '#603b31bd', '#ffdfa5', 4);
  }
  if (slot === 'oven') {
    rectangle(5, 20, 118, 92, 9, ctx, '#492e41bb', '#d1cad1', 4);
    rectangle(18, 30, 92, 65, 8, ctx, '#542936', '#7f595f', 3);
    for (const x of [24, 54, 84]) rectangle(x, 64, 20, 16, 6, ctx, '#ff8b51c9');
  }
  if (!['island', 'pass', 'wood'].includes(slot)) return;
  rectangle(4, 4, 120, 120, 8, ctx, '#fff3d92e', lining, 3);
  rectangle(8, 8, 112, 112, 5, ctx, null, cream, 2);
  if (slot === 'pass') {
    rectangle(10, 10, 108, 108, 7, ctx, '#b8eed5b8', trim, 3);
    for (const x of [37, 91]) {
      const tip = x < 64 ? x - 16 : x + 16;
      line(ctx, '#23755abf', 9, [[x, 44], [tip, 64], [x, 84]]);
    }
  } else {
    for (const [x, y] of [[16, 30], [21, 93], [87, 76]]) line(ctx, '#a5633f36', 2, [[x, y], [x+23, y-2], [x+30, y]]);
    if (slot === 'island') flourish(ctx, 64, 64, .95, trim + '4e');
  }
}

function paintAtlas(trim, low) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = low ? 256 : 512;
  const ctx = sheet.getContext('2d');
  if (!ctx) return null;
  if (low) ctx.scale(.5, .5);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [slot, index] of Object.entries(SLOT)) {
    ctx.save();
    ctx.translate(index % 4 * 128, Math.floor(index / 4) * 128);
    if (slot === 'lane') {
      for (const y of [8, 48, 88]) rectangle(8, y, 112, 26, 2, ctx, '#fff7ccb0');
    } else if (['tile', 'plank', 'carpet', 'ice'].includes(slot)) floorPaint(ctx, slot, trim);
    else cabinetPaint(ctx, slot, trim);
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(sheet);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addFace(batch, type, x, y, z, size, front = false) {
  const { p, uv } = batch;
  const half = size * .5, depth = front ? 0 : half, rise = front ? size * .345 : 0;
  const col = SLOT[type] % 4, row = Math.floor(SLOT[type] / 4);
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
    p.push(x + (u ? half : -half), y + (v ? rise : -rise), z + (v ? -depth : depth));
    uv.push((col + (u ? .994 : .006)) / 4, 1 - (row + (v ? .006 : .994)) / 4);
  }
}

function applyTile(game, batch, tile, pos, unit) {
  const { kind, c, r } = tile, { x, z } = pos;
  if (kind === 'floor' || kind === 'ice') {
    const lane = game.level.cartRow === r;
    const pattern = kind === 'ice' ? 'ice' : lane ? 'lane' : SLOT[game.env.floor] != null ? game.env.floor : 'tile';
    addFace(batch, pattern, x, .084, z, unit * .99);
    return;
  }
  if (kind === 'counter') {
    const relay = c === 6 && r > 0 && r < game.k.rows - 1 && game.level.mech.some(m => m === 'split' || m === 'shift');
    const island = r > 0 && r < game.k.rows - 1 && c > 0 && c < game.k.cols - 1;
    addFace(batch, relay ? 'pass' : island ? 'island' : 'wood', x, .985, z, unit * .97);
  }
  const front = game.k.tiles[(r+1) * game.k.cols + c];
  if (front && !['floor', 'gang', 'ice', 'water'].includes(front.kind)) return;
  if (!['counter', 'board', 'plates', 'crate', 'sink', 'stove'].includes(kind)) return;
  const slot = kind === 'crate' ? 'crate' : kind === 'stove' ? 'oven' : 'drawer';
  addFace(batch, slot, x, .47, z + unit * .49 + .005, unit * .9, true);
}

export function dressKitchen(game, unit, low) {
  const map = paintAtlas(game.style.trim, low);
  if (!map) return;
  const ink = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const batches = game.halves.map(() => ({ p: [], uv: [] }));
  game.k.tiles.forEach((tile, i) => {
    const side = !game.k.drift || tile.c < 6 ? 0 : tile.c > 6 ? 2 : 1;
    applyTile(game, batches[side], tile, game.anchors[i].g.position, unit);
  });
  batches.forEach(({ p, uv }, i) => {
    if (!p.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const face = new THREE.Mesh(geo, ink);
    face.userData.krDecor = true;
    game.halves[i].add(face);
  });
}

// 出餐铃旁的三枚星灯与本关实时星级共用同一门槛。
export function serveWindow(game, station) {
  const trim = game.style.passTop;
  for (const x of [-.48, .48]) station.add(cyl(.044, .055, .68, '#a8754a', x, .98, -.43, { seg: 8, cast: false }));
  station.add(cbox(1.22, .12, .48, trim, 0, 1.66, -.35, { r: .05, cast: false }));
  for (const x of [-.4, 0, .4]) station.add(cbox(.19, .13, .49, '#fff4d4', x, 1.67, -.35, { r: .025, cast: false }));
  if (game.partnerTickets || game.isCamp) return;
  const off = mat('#724937'), on = glow('#fff7b0', '#ffd450', .84, 1.7);
  const lamps = [-.29, 0, .29].map(x => sph(.085, off, x, 1.53, -.09, { cast: false }));
  station.add(...lamps);
  game.serveLights = { lamps, off, on };
}

export function syncServeWindow(game) {
  const row = game.serveLights;
  if (!row || row.score === game.score) return;
  row.score = game.score;
  row.lamps.forEach((lamp, i) => { lamp.material = game.score >= game.starAt[i] ? row.on : row.off; });
}
