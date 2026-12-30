// 水族箱里的小雕塑先写入同一组顶点，按场景、鱼种或材质合并提交。
import { THREE } from '../core/kit.js';

const TAU = 2 * Math.PI;
const UP = new THREE.Vector3(0, 1, 0);

export class AquariumSculpt {
  constructor(low = false) {
    this.low = low;
    this.vertices = []; this.colors = []; this.indices = []; this.joints = [];
    this.tones = new Map();
  }

  point(x, y, z, tone, weight = 0) {
    let color = this.tones.get(tone);
    if (!color) {
      const rgb = parseInt(tone.slice(1), 16);
      color = [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255];
      this.tones.set(tone, color);
    }
    this.vertices.push(x, y, z);
    this.colors.push(...color);
    this.joints.push(weight);
    return this.joints.length - 1;
  }

  strip(a, b, closed = false) {
    const n = closed ? a.length : a.length - 1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % a.length;
      this.indices.push(a[i], b[i], a[j], b[i], b[j], a[j]);
    }
  }

  oval(tone, x, y, z, sx, sy = sx, sz = sx, angle = 0, detail = 8, joint = 0, yaw = 0) {
    const sides = this.low ? Math.max(5, Math.floor(detail * .74)) : detail;
    const rows = Math.max(3, Math.ceil(sides * .55));
    const ca = Math.cos(angle), sa = Math.sin(angle), cy = Math.cos(yaw), syaw = Math.sin(yaw);
    let prev = null;
    for (let row = 0; row <= rows; row++) {
      const latitude = Math.PI * (row / rows - .5);
      const v = Math.sin(latitude) * sy, r = Math.max(.001, Math.cos(latitude));
      const ring = [];
      for (let i = 0; i < sides; i++) {
        const a = i * TAU / sides, u = Math.cos(a) * sx * r, w = Math.sin(a) * sz * r;
        const dx = u * ca - v * sa;
        ring.push(this.point(x + dx * cy + w * syaw, y + u * sa + v * ca, z + w * cy - dx * syaw, tone, joint));
      }
      if (prev) this.strip(prev, ring, true);
      prev = ring;
    }
  }

  tube(tone, control, sides = 6, joint = 0) {
    const q = new THREE.Quaternion(), tangent = new THREE.Vector3(), vertex = new THREE.Vector3();
    let prev = null;
    for (let i = 0; i < control.length; i++) {
      const [x,y,z,r,color = tone,weight = joint] = control[i];
      const a = control[Math.max(0,i-1)], b = control[Math.min(control.length-1,i+1)];
      q.setFromUnitVectors(UP, tangent.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize());
      const row = [];
      for (let j = 0; j < sides; j++) {
        const rad = j * TAU / sides;
        vertex.set(Math.cos(rad)*r, 0, Math.sin(rad)*r).applyQuaternion(q);
        row.push(this.point(x + vertex.x, y + vertex.y, z + vertex.z, color, weight));
      }
      if (prev) this.strip(prev,row,true);
      prev = row;
    }
  }

  leaf(tone, tip, rows, joint = 0) {
    let prev = null;
    for (let i = 0; i < rows.length; i++) {
      const [x,y,z,w,h,d,bow = .012,flex = joint] = rows[i];
      const color = i === rows.length - 1 ? tip : tone;
      const ring = [this.point(x-w,y-h,z-d,color,flex),this.point(x,y,z+bow,color,flex),this.point(x+w,y+h,z+d,color,flex)];
      if (prev) this.strip(prev,ring);
      prev = ring;
    }
  }

  finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('tint', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('joint', new THREE.Float32BufferAttribute(this.joints, 1));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    return geometry;
  }
}
