// 头顶表情符号：爱心、音符、闪光、汗滴、省略号、感叹号、问号、Zzz。
// 贴图用画布现画（不依赖 emoji 字体，各平台一致），每种一张、全局共用；每个角色只有一个精灵，换符号时换贴图。
// 静态渲染（图标、剧情立绘）不挂表情，由 Character.noEmotes 控制。
import { THREE } from '../core/kit.js';

export const EMOTE_KINDS = Object.freeze(['heart', 'note', 'sparkle', 'sweat', 'dots', 'exclaim', 'question', 'zzz']);
const BUBBLED = new Set(['dots', 'exclaim', 'question']);
const SIZE = 128;
const canvases = new Map(), textures = new Map(), urls = new Map();

function heartPath(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s * 1.1, y - s * 0.35, x - s * 0.5, y - s * 1.05, x, y - s * 0.5);
  c.bezierCurveTo(x + s * 0.5, y - s * 1.05, x + s * 1.1, y - s * 0.35, x, y + s * 0.35);
  c.closePath();
}
function starPath(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.32 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
}
// 白色描边 + 填色，让符号压在任何背景上都清楚
function ink(c, fill, line = 9) {
  c.lineJoin = 'round'; c.lineWidth = line; c.strokeStyle = '#fffdf9'; c.stroke();
  c.fillStyle = fill; c.fill();
}
function text(c, str, x, y, size, fill) {
  c.font = `900 ${size}px "Arial Rounded MT Bold", "PingFang SC", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = 10; c.strokeStyle = '#fffdf9'; c.strokeText(str, x, y);
  c.fillStyle = fill; c.fillText(str, x, y);
}

function drawEmote(kind) {
  if (canvases.has(kind)) return canvases.get(kind);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  const c = cv.getContext('2d');
  if (!c) return null;
  if (BUBBLED.has(kind)) {
    // 圆角对话泡 + 小尾巴（尾巴朝左下，指向角色头顶）
    c.beginPath(); c.arc(66, 56, 44, 0, Math.PI * 2);
    c.moveTo(34, 84); c.lineTo(22, 112); c.lineTo(52, 94); c.closePath();
    c.lineWidth = 6; c.strokeStyle = '#e7cfd9'; c.stroke(); c.fillStyle = '#fffdf9'; c.fill();
  }
  if (kind === 'heart') { heartPath(c, 64, 70, 46); ink(c, '#ff6f9c'); heartPath(c, 98, 30, 14); ink(c, '#ffa3c2', 6); }
  else if (kind === 'note') {
    c.beginPath(); c.ellipse(46, 92, 18, 13, -0.4, 0, Math.PI * 2); c.rect(56, 24, 9, 68); c.moveTo(56, 24); c.lineTo(98, 14); c.lineTo(98, 30); c.lineTo(65, 40); c.closePath();
    ink(c, '#9a7be0');
    c.beginPath(); c.ellipse(90, 74, 14, 10, -0.4, 0, Math.PI * 2); c.rect(97, 30, 7, 44); ink(c, '#b79cf0', 6);
  } else if (kind === 'sparkle') { starPath(c, 58, 66, 50); ink(c, '#ffc93c'); starPath(c, 102, 26, 18); ink(c, '#ffe27a', 6); }
  else if (kind === 'sweat') {
    c.beginPath(); c.moveTo(64, 14); c.bezierCurveTo(70, 40, 98, 62, 98, 84); c.arc(64, 84, 34, 0, Math.PI); c.bezierCurveTo(30, 62, 58, 40, 64, 14); c.closePath();
    ink(c, '#7cc8f2');
    c.beginPath(); c.ellipse(52, 80, 7, 12, -0.3, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill();
  } else if (kind === 'dots') { for (const x of [42, 66, 90]) { c.beginPath(); c.arc(x, 58, 8, 0, Math.PI * 2); c.fillStyle = '#8a7a86'; c.fill(); } }
  else if (kind === 'exclaim') text(c, '!', 66, 58, 76, '#ff7a45');
  else if (kind === 'question') text(c, '?', 66, 60, 72, '#5aa0e0');
  else if (kind === 'zzz') { text(c, 'Z', 44, 84, 54, '#8fa3d9'); text(c, 'z', 78, 52, 40, '#a7b7e6'); text(c, 'z', 104, 26, 28, '#bdcaf0'); }
  canvases.set(kind, cv);
  return cv;
}

export function emoteTexture(kind) {
  if (textures.has(kind)) return textures.get(kind);
  const cv = drawEmote(kind);
  if (!cv) return null;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true; // 全局共用，角色释放时不跟着销毁
  textures.set(kind, tex);
  return tex;
}
// 给 DOM（剧情立绘角标）用的同款图片
export function emoteImageURL(kind) {
  if (urls.has(kind)) return urls.get(kind);
  const cv = drawEmote(kind);
  const url = cv ? cv.toDataURL('image/png') : '';
  urls.set(kind, url);
  return url;
}

const easeOutBack = (x) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);

// 每个角色一个：show() 换符号并从头播放（弹出 → 轻浮 → 淡出），loop 的符号（Zzz）一直循环到 clear()。
export class EmoteBubble {
  constructor(root, { height = 2.02, side = 0.44, scale = 0.46 } = {}) {
    this.root = root; this.height = height; this.side = side; this.size = scale;
    this.sprite = null; this.kind = null; this.t = 0; this.life = 0; this.loop = false;
  }
  show(kind, { life = 1.7, loop = false } = {}) {
    if (!EMOTE_KINDS.includes(kind)) return false;
    this.kind = kind; this.t = 0; this.life = Math.max(0.4, life); this.loop = !!loop;
    const map = emoteTexture(kind);
    if (!map) return true; // 无画布环境（测试/服务端）只记状态
    if (!this.sprite) {
      this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
      this.sprite.name = 'character-emote';
      this.sprite.renderOrder = 12;
      this.sprite.raycast = () => {}; // 不挡点击
      this.root.add(this.sprite);
    }
    this.sprite.material.map = map; this.sprite.material.needsUpdate = true;
    this.sprite.visible = true;
    this.update(0);
    return true;
  }
  clear() { this.kind = null; if (this.sprite) this.sprite.visible = false; }
  update(dt) {
    if (!this.kind) return;
    this.t += dt;
    if (this.loop && this.t > this.life) this.t -= this.life;
    if (!this.loop && this.t >= this.life) { this.clear(); return; }
    const s = this.sprite;
    if (!s) return;
    const pop = easeOutBack(Math.min(1, this.t / 0.24));
    // 循环符号（Zzz）每轮淡入淡出一次，像一串接一串冒出来
    const fade = this.loop ? Math.min(1, this.t / 0.2, (this.life - this.t) / 0.3) : Math.min(1, (this.life - this.t) / 0.32);
    const rise = this.kind === 'zzz' || this.kind === 'heart' ? this.t / this.life * 0.16 : Math.min(1, this.t / this.life * 2) * 0.05;
    const k = Math.max(0.01, pop) * this.size;
    s.scale.set(k, k, 1);
    s.position.set(this.side, this.height + rise + Math.sin(this.t * 4.2) * 0.022, 0.05);
    s.material.opacity = Math.max(0, fade);
    s.material.rotation = this.kind === 'sparkle' ? Math.sin(this.t * 3.4) * 0.18 : this.kind === 'sweat' ? -0.15 : 0;
  }
}
