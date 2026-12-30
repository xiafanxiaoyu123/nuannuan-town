// 同屏双人共用布面、同一比赛时钟和独立的两路输入。这里只显示本地比赛已判定的格子。
import { h } from '../../core/util.js';
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { gameQuitButton } from '../../ui/components/game-quit.js';
import { FIELD, PATTERN_GOAL } from '../../shared/dye.js';
import { nearestStitch } from '../../shared/dye-stitches.js';

const SIDES = [
  { id: 1, name: '樱粉', keys: ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF'], hint: 'WASD · F' },
  { id: 2, name: '晴蓝', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'], hint: '方向键 · 回车' },
];
const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };

function buildSide({ id, name, keys, hint }) {
  const knob = h('i', {});
  const stick = h('div', { class: 'dye-duet-stick', role: 'group', 'aria-label': id + ' 号摇杆' }, knob);
  const dab = h('button', { class: 'dye-duet-dab', type: 'button', 'data-dye-dab': id }, '原地补色');
  const score = h('b', {}), ink = h('i', {});
  const side = h('section', { class: 'dye-duet-side', 'data-hand': id },
    h('div', { class: 'dye-duet-label' }, h('strong', {}, id + 'P · ' + name), score, h('span', {}, ink)),
    h('small', {}, hint), dab, stick);
  const needle = h('i', {}, '➤');
  const marker = h('div', { class: 'dye-duet-marker', 'data-hand': id }, h('b', {}, id + 'P'), needle);
  return { id, keys, side, dab, score, stick, knob, ink, marker, needle, finger: null, press: null, x: 0, z: 0 };
}

function moveStick(hand, x, z) {
  const r = Math.hypot(x, z);
  hand.x = r < 0.12 ? 0 : x / Math.max(1, r);
  hand.z = r < 0.12 ? 0 : z / Math.max(1, r);
  hand.knob.style.transform = `translate(${hand.x * 54}%,${hand.z * 54}%)`;
}

export class DyeDuet {
  constructor(game) {
    this.game = game;
    this.events = new AbortController();
    this.keys = new Set();
    this.sides = SIDES.map(buildSide);
    this.point = game.camera.position.clone();
    const quit = gameQuitButton({ label: '暂停', ariaLabel: '暂停 / 离开染坊', title: '暂停（Esc）', onClick: () => game._askQuit() });
    this.els = { quit };
    this.timer = h('b', {});
    this.ratio = h('b', {});
    this.phrase = h('div', { class: 'dye-duet-note' });
    this.count = h('div', { class: 'dye-count' });
    this.el = h('div', { class: 'dye-hud dye-duet', 'data-dye-duet-play': '' },
      ...this.sides.flatMap(hand => [hand.side, hand.marker]),
      h('div', { class: 'dye-duet-top' }, h('strong', {}, game.pattern.name), this.ratio, this.timer,
        game.net.practice && practiceFinish(game)),
      this.phrase, this.count, quit);
    document.getElementById('ui')?.append(this.el);
    this.attach();
  }

  attach() {
    const signal = this.events.signal;
    const key = e => {
      if (this.game._uiBlocked()) return;
      if (e.code === 'Escape' && !e.repeat && e.type === 'keydown') { this.game._askQuit(); return; }
      if (!this.sides.some(hand => hand.keys.includes(e.code))) return;
      e.preventDefault();
      if (e.type === 'keydown') this.keys.add(e.code);
      else this.keys.delete(e.code);
    };
    window.addEventListener('keydown', key, { signal });
    window.addEventListener('keyup', key, { signal });
    window.addEventListener('blur', () => this.clearAll(), { signal });
    for (const hand of this.sides) this.listen(hand, signal);
  }

  listen(hand, signal) {
    const drag = e => {
      if (e.pointerId !== hand.finger) return;
      const b = hand.stick.getBoundingClientRect();
      moveStick(hand, (e.clientX - b.left - b.width / 2) / (b.width * 0.35), (e.clientY - b.top - b.height / 2) / (b.height * 0.35));
    };
    const release = e => {
      if (e.pointerId === hand.finger) { hand.finger = null; moveStick(hand, 0, 0); }
      if (e.pointerId === hand.press) hand.press = null;
    };
    for (const [button, slot] of [[hand.stick, 'finger'], [hand.dab, 'press']]) {
      button.addEventListener('pointerdown', e => {
        if (hand[slot] !== null || this.game._uiBlocked()) return;
        e.preventDefault();
        hand[slot] = e.pointerId;
        button.setPointerCapture?.(e.pointerId);
        drag(e);
      }, { signal });
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, release, { signal });
    }
    hand.stick.addEventListener('pointermove', drag, { signal });
  }

  clearAll() {
    this.keys.clear();
    for (const hand of this.sides) {
      hand.finger = hand.press = null;
      moveStick(hand, 0, 0);
    }
  }
  clearTouch() { this.clearAll(); }
  detach() { this.events.abort(); this.clearAll(); }
  destroy() { this.detach(); this.el.remove(); }
  setVisible(on) { this.el.classList.toggle('hide', !on); }
  setCount(text) {
    if (text !== this.count.textContent) this.count.replaceChildren(...(text ? [h('span', {}, text)] : []));
  }
  toast(text, life = 1800) {
    write(this.phrase, text);
    this.noteUntil = this.game.time + life / 1000;
  }

  read(hand) {
    const [left, right, up, down, dab] = hand.keys;
    const x = Number(this.keys.has(right)) - Number(this.keys.has(left));
    const z = Number(this.keys.has(down)) - Number(this.keys.has(up));
    const len = Math.max(1, Math.hypot(x, z));
    const held = hand.press !== null || this.keys.has(dab);
    hand.dab.classList.toggle('on', held);
    return { mx: x / len || hand.x, mz: z / len || hand.z, dab: held };
  }

  apply() {
    this.game.net.queueDuet(this.sides.map(hand => this.read(hand)));
  }

  sync(state) {
    const g = this.game, sample = g.net.stitches();
    if (this.sample !== sample) {
      const { score, counts, quota } = sample;
      const weave = g.net.weave;
      g.field.showMissing(sample.thumb, weave);
      write(this.ratio, `匹配 ${score.ratio}% / ${PATTERN_GOAL}%`);
      for (const hand of this.sides) {
        const left = weave.sides[hand.id - 1].length;
        const line = score.missed ? (counts[hand.id] || 0) + ' 格 · 目标 ' + quota : left ? '待换色 ' + left + ' 格' : '已完成';
        write(hand.score, line);
      }
      if (this.weave && this.weave.cleared < weave.cleared) {
        audio.sfx('sparkle');
        this.toast('合绣 ' + weave.cleared + ' 幅 · 下一幅「' + weave.name + '」');
      }
      if (this.sample && score.ratio >= PATTERN_GOAL && this.sample.score.ratio < PATTERN_GOAL) {
        audio.sfx('sparkle');
        this.toast('匹配达标了！两边各染 ' + quota + ' 格，完成双人合绣');
      }
      this.sample = sample;
      this.weave = weave;
    }
    const secs = Math.max(0, Math.ceil(state.duration - state.time));
    write(this.timer, g.net.practice ? '练习' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
    if (state.time >= (this.noteUntil || 0)) {
      const tip = !sample.score.missed ? '「' + this.weave.name + '」沿箭头各补自己的颜色 · 已合绣 ' + this.weave.cleared + ' 幅'
        : state.time < 9 ? '两边摇杆各控一人，靠近紫格自动染 · 松手回墨'
          : '每人至少 ' + sample.quota + ' 格可合绣 · 已染 ' + sample.score.hit + ' / ' + sample.score.target + ' 格';
      write(this.phrase, tip);
    }
  }

  frame() {
    const { camera, match } = this.game;
    const tan = Math.tan(camera.fov * Math.PI / 360);
    const height = Math.max(FIELD.rows / 0.71, FIELD.cols / camera.aspect / 0.61) * FIELD.cell / (2 * tan);
    camera.position.set(0, height, height * 0.16);
    camera.lookAt(0, 0, -0.82);
    camera.updateMatrixWorld(true);
    for (const hand of this.sides) {
      const p = match.players.find(q => q.i === hand.id);
      if (!p) continue;
      const x = (p.x - FIELD.cols / 2) * FIELD.cell, z = (p.z - FIELD.rows / 2) * FIELD.cell;
      const pos = app.project(this.point.set(x, 0.3, z), camera);
      hand.marker.style.transform = `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)`;
      hand.ink.style.transform = `scaleX(${Math.max(0, Math.min(1, p.ink / 100))})`;
      const site = this.weave && nearestStitch(this.weave.sides[hand.id - 1], p);
      hand.needle.hidden = !site;
      if (site) hand.needle.style.transform = `rotate(${Math.atan2(site.z - p.z, site.x - p.x)}rad) translateX(1.2em)`;
    }
  }
}

export function practiceFinish(game) {
  return h('button', { class: 'dye-stop-study bento-tile', type: 'button', 'data-dye-finish-study': '',
    onclick: () => game.net.finishPractice(),
  }, '收笔');
}
