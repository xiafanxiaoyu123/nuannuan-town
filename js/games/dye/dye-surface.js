// 染坊布面：静态织纹只计算一次，染色按变更格及其四邻格更新。
import { THREE } from '../../core/kit.js';
import { FIELD, PALETTE } from '../../shared/dye.js';

const SUB = 10, WIDTH = FIELD.cols * SUB, HEIGHT = FIELD.rows * SUB;
const BLANK = [255, 249, 240];
const COLORS = PALETTE.map(c => c ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)] : BLANK);
const byte = n => Math.max(0, Math.min(255, n | 0));

export function seamHalfWidthAtGridX(x) {
  return 1.38 + Math.sin(Math.max(0, Math.min(1, x / FIELD.cols)) * Math.PI) * 0.84;
}

// 邻格关系只有16种。圆角距离及湿漆描边在初始化计算，连续喷染时不重复求平方根。
const EDGES = Array.from({ length: 16 }, (_, mask) => {
  const result = new Int8Array(SUB * SUB), R = 4.2;
  const L = mask & 1, Rg = mask & 2, N = mask & 4, S = mask & 8;
  for (let y = 0; y < SUB; y++) for (let x = 0; x < SUB; x++) {
    let cut = false, edge = 99;
    for (const [test, dx, dy] of [
      [!L && !S && x < R && y < R, R - x, R - y],
      [!Rg && !S && x >= SUB - R && y < R, x - (SUB - 1 - R), R - y],
      [!L && !N && x < R && y >= SUB - R, R - x, y - (SUB - 1 - R)],
      [!Rg && !N && x >= SUB - R && y >= SUB - R, x - (SUB - 1 - R), y - (SUB - 1 - R)],
    ]) if (test) { const d = Math.hypot(dx, dy); if (d > R) cut = true; else edge = Math.min(edge, R - d); }
    if (!L) edge = Math.min(edge, x); if (!Rg) edge = Math.min(edge, SUB - 1 - x);
    if (!S) edge = Math.min(edge, y); if (!N) edge = Math.min(edge, SUB - 1 - y);
    result[y * SUB + x] = cut ? -128 : edge < 1.25 ? -24 : edge < 2.5 ? 14 : 0;
  }
  return result;
});

// 每张地图一块不同的布（底色只作衬托，浅而不抢染料颜色）。px / py 是布面像素（每米 10 像素），x / z 是格子。
const FABRICS = {
  // 拉链大峡谷：本白帆布 + 粉笔裁剪格
  canyon(px, py, x, z, sx, sy) {
    const chalk = (x % 8 === 0 && sx === 0 && (py & 4)) || (z % 8 === 0 && sy === 0 && (px & 4));
    const v = ((px + py) % 3 === 0 ? 4 : (px - py + 1000) % 4 === 0 ? -5 : 0) + (chalk ? -14 : 0);
    return [244 + v, 230 + v, 206 + v];
  },
  // 旋转百褶舞台：粉紫格纹裙布
  turntable(px, py, x, z) {
    const n = (((x >> 2) & 1) + ((z >> 2) & 1));
    const c = n === 2 ? [238, 208, 232] : n === 1 ? [248, 226, 241] : [254, 242, 250];
    const v = (px + py) % 4 === 0 ? -3 : 0;
    return [c[0] + v, c[1] + v, c[2] + v];
  },
  // 毛线滑索阁楼：奶油与浅蓝相间的粗针毛衣
  zipline(px, py, x, z) {
    const row = (py / 60 | 0) % 2;
    const c = row ? [226, 238, 244] : [247, 240, 226];
    const v = (px + Math.abs((py % 8) - 4)) % 8 < 2 ? -9 : 0;
    return [c[0] + v, c[1] + v, c[2] + v];
  },
  // 蒸汽传送工坊：薄荷工装细条布
  ribbon(px, py) {
    const stripe = px % 30 < 3;
    const dash = py % 40 < 6 && px % 30 > 13 && px % 30 < 16;
    const c = stripe ? [190, 222, 214] : dash ? [255, 208, 176] : [226, 243, 237];
    const v = (px + py) % 3 === 0 ? -2 : 0;
    return [c[0] + v, c[1] + v, c[2] + v];
  },
  // 海绵魔术贴迷宫：奶黄华夫格
  sponge(px, py) {
    const gx = px % 30, gy = py % 30;
    const groove = gx < 3 || gy < 3;
    const pore = !groove && ((gx - 16) ** 2 + (gy - 16) ** 2) < 12;
    const c = groove ? [240, 214, 150] : pore ? [249, 232, 178] : [255, 244, 204];
    return c;
  },
};

export class DyeSurface {
  constructor({ canvas = document.createElement('canvas'), theme = 'canyon', seam = true } = {}) {
    this.theme = Object.hasOwn(FABRICS, theme) ? theme : 'canyon'; this.withSeam = seam;
    this.canvas = canvas; canvas.width = WIDTH; canvas.height = HEIGHT;
    this.ctx = canvas.getContext('2d', { willReadFrequently: false });
    this.image = this.ctx.createImageData(WIDTH, HEIGHT);
    this.base = new Uint8ClampedArray(this.image.data.length);
    this.twill = new Int8Array(WIDTH * HEIGHT);
    this.seam = new Uint8Array(WIDTH * HEIGHT);
    this.owners = new Uint8Array(FIELD.cols * FIELD.rows);
    this.version = -1; this.grid = null;
    this.tex = new THREE.CanvasTexture(canvas);
    this.tex.flipY = false; this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false;
    this._buildBase(); this.paint(null, { full: true });
  }

  // 换地图：换布料并整块重画（已染的颜色保留）
  setTheme(theme, { seam = true } = {}) {
    const next = Object.hasOwn(FABRICS, theme) ? theme : 'canyon';
    if (next === this.theme && seam === this.withSeam) return;
    this.theme = next; this.withSeam = seam;
    this._buildBase();
    this.paint(this.grid, { full: true });
  }

  _buildBase() {
    const fabric = FABRICS[this.theme];
    this.seam.fill(0);
    for (let z = 0; z < FIELD.rows; z++) for (let x = 0; x < FIELD.cols; x++) {
      for (let sy = 0; sy < SUB; sy++) for (let sx = 0; sx < SUB; sx++) {
        const px = x * SUB + sx, py = (FIELD.rows - 1 - z) * SUB + sy;
        const pixel = py * WIDTH + px, k = pixel * 4;
        const twill = (px + py) % 3 === 0 ? 4 : (px - py + 1000) % 4 === 0 ? -5 : 0;
        this.twill[pixel] = twill;
        const distZ = Math.abs(z + (SUB - 0.5 - sy) / SUB - 22);
        const halfGap = seamHalfWidthAtGridX(x + (sx + 0.5) / SUB);
        let color;
        if (this.withSeam && z >= 18 && z <= 25 && distZ <= halfGap + 0.62) {
          this.seam[pixel] = 1;
          if (distZ <= halfGap) {
            const edge = Math.max(0, 1 - (halfGap - distZ) / Math.max(0.35, halfGap));
            // 裂谷是一道深靛牛仔布的缝：中间不画虚线（画了就成了柏油马路）
            const abyss = Math.round(edge * 26 + (((px + py) & 2) ? 4 : 0));
            color = [46 + abyss, 54 + abyss, 92 + abyss];
          } else {
            const band = distZ - halfGap;
            // 两岸的牛仔布边 + 一道橙色明线
            color = Math.abs(band - 0.3) < 0.07 && (px >> 2) % 3 !== 0 ? [246, 178, 92] : [92, 110, 158];
          }
        } else {
          color = fabric(px, py, x, z, sx, sy).map(byte);
        }
        this.base[k] = color[0]; this.base[k + 1] = color[1]; this.base[k + 2] = color[2]; this.base[k + 3] = 255;
      }
    }
  }

  _paintCell(index, own) {
    const x = index % FIELD.cols, z = (index / FIELD.cols) | 0, owner = own?.[index] || 0;
    const mask = (x > 0 && own?.[index - 1] === owner ? 1 : 0)
      | (x < FIELD.cols - 1 && own?.[index + 1] === owner ? 2 : 0)
      | (z > 0 && own?.[index - FIELD.cols] === owner ? 4 : 0)
      | (z < FIELD.rows - 1 && own?.[index + FIELD.cols] === owner ? 8 : 0);
    const edge = EDGES[mask], color = COLORS[owner] || BLANK, data = this.image.data;
    for (let sy = 0; sy < SUB; sy++) for (let sx = 0; sx < SUB; sx++) {
      const pixel = ((FIELD.rows - 1 - z) * SUB + sy) * WIDTH + x * SUB + sx, k = pixel * 4;
      const rim = edge[sy * SUB + sx];
      for (let c = 0; c < 3; c++) {
        const painted = color[c] + rim + (this.twill[pixel] >> 1);
        // 裂谷依然是深色木槽与黄铜边，染色后必须显出所属颜色，不能成为隐藏计分区。
        data[k + c] = !owner || rim === -128 ? this.base[k + c]
          : byte(this.seam[pixel] ? painted * 0.86 + this.base[k + c] * 0.14 : painted);
      }
      data[k + 3] = 255;
    }
  }

  paint(grid, { full = false } = {}) {
    const own = grid?.own, reset = full || grid !== this.grid || (grid && grid.version < this.version);
    const dirty = new Set(); let changedCells = 0;
    for (let i = 0; i < this.owners.length; i++) {
      const value = own?.[i] || 0;
      if (reset || value !== this.owners[i]) {
        changedCells++; dirty.add(i);
        const x = i % FIELD.cols, z = (i / FIELD.cols) | 0;
        if (x > 0) dirty.add(i - 1); if (x < FIELD.cols - 1) dirty.add(i + 1);
        if (z > 0) dirty.add(i - FIELD.cols); if (z < FIELD.rows - 1) dirty.add(i + FIELD.cols);
        this.owners[i] = value;
      }
    }
    let left = WIDTH, top = HEIGHT, right = 0, bottom = 0;
    for (const index of dirty) {
      this._paintCell(index, own);
      const x = index % FIELD.cols * SUB, y = (FIELD.rows - 1 - ((index / FIELD.cols) | 0)) * SUB;
      left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + SUB); bottom = Math.max(bottom, y + SUB);
    }
    if (dirty.size) {
      this.ctx.putImageData(this.image, 0, 0, left, top, right - left, bottom - top);
      this.tex.needsUpdate = true;
    }
    this.grid = grid; this.version = grid?.version ?? -1;
    this.lastUpdate = { full: reset, changedCells, drawnCells: dirty.size, drawnPixels: dirty.size * SUB * SUB };
    return dirty.size > 0;
  }
  sync(grid) {
    if (!grid || (grid === this.grid && grid.version === this.version)) return false;
    return this.paint(grid);
  }
  dispose() { this.tex.dispose(); }
}

// 木槽、拉链齿与便桥会遮住布面。把同一归属网格投影到其原有材质上，保留几何和光泽。
export class DyeOwnershipProjection {
  constructor() {
    this.data = new Uint8Array(FIELD.cols * FIELD.rows * 4);
    this.owners = new Uint8Array(FIELD.cols * FIELD.rows);
    this.texture = new THREE.DataTexture(this.data, FIELD.cols, FIELD.rows, THREE.RGBAFormat);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.flipY = false;
    this.texture.magFilter = this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false; this.texture.needsUpdate = true;
    this.materials = new Map(); this.grid = null; this.version = -1;
  }
  attach(root) {
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      const wrap = original => {
        if (this.materials.has(original)) return this.materials.get(original);
        const material = original.clone(), previous = original.onBeforeCompile;
        material.onBeforeCompile = (shader, renderer) => {
          previous?.call(material, shader, renderer);
          shader.uniforms.dyeOwnershipMap = { value: this.texture };
          shader.vertexShader = 'varying vec2 vDyeOwnershipUv;\n' + shader.vertexShader.replace('#include <project_vertex>', `
            vec4 dyeWorldPosition = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
              dyeWorldPosition = batchingMatrix * dyeWorldPosition;
            #endif
            #ifdef USE_INSTANCING
              dyeWorldPosition = instanceMatrix * dyeWorldPosition;
            #endif
            dyeWorldPosition = modelMatrix * dyeWorldPosition;
            vDyeOwnershipUv = vec2(dyeWorldPosition.x / ${(FIELD.cols * FIELD.cell).toFixed(1)} + 0.5, dyeWorldPosition.z / ${(FIELD.rows * FIELD.cell).toFixed(1)} + 0.5);
            #include <project_vertex>`);
          shader.fragmentShader = 'uniform sampler2D dyeOwnershipMap;\nvarying vec2 vDyeOwnershipUv;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            vec4 dyeOwner = texture2D(dyeOwnershipMap, clamp(vDyeOwnershipUv, vec2(0.0001), vec2(0.9999)));
            diffuseColor.rgb = mix(diffuseColor.rgb, dyeOwner.rgb, dyeOwner.a * 0.86);`);
        };
        material.customProgramCacheKey = () => original.customProgramCacheKey() + '|dye-ownership-v1';
        this.materials.set(original, material); return material;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(wrap) : wrap(mesh.material);
    });
  }
  sync(grid) {
    if (!grid || (grid === this.grid && grid.version === this.version)) return false;
    let changed = false;
    for (let i = 0; i < this.owners.length; i++) {
      const owner = grid.own[i]; if (owner === this.owners[i]) continue;
      this.owners[i] = owner; changed = true; const k = i * 4, c = COLORS[owner] || BLANK;
      this.data[k] = c[0]; this.data[k + 1] = c[1]; this.data[k + 2] = c[2]; this.data[k + 3] = owner ? 255 : 0;
    }
    this.grid = grid; this.version = grid.version;
    if (changed) this.texture.needsUpdate = true;
    return changed;
  }
  dispose() { this.texture.dispose(); this.materials.clear(); }
}
