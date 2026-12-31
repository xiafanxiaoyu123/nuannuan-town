// 甲板只读船夫游戏的当前步骤与计时，接鱼和量鱼共用一枚潮汐盘。
import { h } from '../core/util.js';
import { ui } from '../ui/ui.js';
import { fishIco } from '../core/icons.js';
import { FISH } from '../shared/fish-catalog.js';
import { DECK_HOLD_INFO, pingPong } from '../shared/fish-deck.js';
import { setText, setAttribute, setClass, setProperty } from '../ui/components/presentation.js';
import { hudArt } from './hud-art.js';

const ARROWS = { left: '左', up: '上', down: '下', right: '右' };
const FISH_NAMES = new Map(FISH.map(f => [f.id, f.name]));
const GUIDES = {
  net: '浮标对准星标时抄网',
  unhook: '依次按亮起的方向，每次 1.5 秒',
  measure: '浮标对准星标时定尺',
  hold: '轻点鱼舱，名贵鱼需要活水',
  log: '刚才钓上来的是哪条鱼？',
  sent: '渔获已收好，正在交给船长',
};
const PICTURES = {
  net: `<g transform="rotate(-36 24 24)" stroke-linecap="round" stroke-linejoin="round">
    <path d="M24 29v15" stroke="#684337" stroke-width="7"/><path d="M24 29v14" stroke="#ffdb87" stroke-width="4"/>
    <ellipse cx="24" cy="17" rx="16" ry="13" fill="#96eeee" stroke="#694732" stroke-width="5"/>
    <path d="M10 12l16 17M15 7l18 19M23 5l15 16M11 22L28 5M16 27L35 8M24 29L39 14" stroke="#fffde6" stroke-width="1.4" fill="none"/>
    <ellipse cx="24" cy="17" rx="16" ry="13" fill="none" stroke="#ffefac" stroke-width="3"/></g>`,
  measure: `<g transform="rotate(-37 24 24)"><rect x="3" y="15" width="42" height="18" rx="4" fill="#ffe48a" stroke="#855036" stroke-width="2"/>
    <path d="M9 16v9m5-9v5m5-5v5m5-5v9m5-9v5m5-5v5m5-5v9" fill="none" stroke="#8e5236" stroke-width="2"/></g>`,
  live: `<path d="M24 3C21 11 8 22 8 30a16 16 0 0032 0C40 22 27 11 24 3" fill="#42c6ca" stroke="#175b85" stroke-width="2"/>
    <path d="M14 31q0 6 7 8" fill="none" stroke="#eefffa" stroke-width="4" stroke-linecap="round"/><circle cx="37" cy="11" r="5" fill="#aff7fb" stroke="#2b88af" stroke-width="2"/>`,
  ice: `<path d="M24 2l19 11v22L24 46 5 35V13z" fill="#afe8fc" stroke="#477cac" stroke-width="2"/>
    <path d="M24 45V24l18-10v20z" fill="#77b2e9"/><path d="M7 14l17 10 17-10M24 24v19M14 14l9-5" stroke="#fff" stroke-width="3" fill="none"/>`,
  arrow: '<path d="M11 23L24 10l13 13M24 11v28" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
};

function emblem(name) {
  if (!PICTURES[name]) return hudArt(name);
  return h('i', { class: 'deck-emblem', 'aria-hidden': 'true',
    html: `<svg viewBox="0 0 48 48" focusable="false">${PICTURES[name]}</svg>` });
}

// 零点在左舷，满刻度在右舷。刻度、目标区和浮标使用同一个角度映射。
const angle = phase => 59 - phase * 118;
function point(phase, radius) {
  const a = angle(phase) * Math.PI / 180;
  return [(170 - radius * Math.sin(a)).toFixed(2), (-64 + radius * Math.cos(a)).toFixed(2)].join(' ');
}
function arc(start, end) {
  return `M${point(start, 165)} A165 165 0 0 0 ${point(end, 165)}`;
}
function tideDial() {
  const track = arc(0, 1);
  const ticks = Array.from({ length: 41 }, (_, i) =>
    `M${point(i / 40, 158)} L${point(i / 40, i % 5 === 0 ? 171 : 165)}`).join(' ');
  const caps = [0, 1].map(t => `<g transform="translate(${point(t, 165)})">
    <circle r="12" fill="#ffe299" stroke="#81523a" stroke-width="2"/>
    <circle r="7" fill="#195166"/><circle r="3" fill="#fff8dc"/></g>`).join('');
  return h('div', { class: 'deck-dial', 'aria-hidden': 'true', html:
    `<svg viewBox="0 0 340 136" focusable="false">
      <defs>
        <linearGradient id="deckBrass" x2="0" y2="1"><stop stop-color="#fffad9"/><stop offset=".48" stop-color="#ffd77b"/><stop offset="1" stop-color="#ba7638"/></linearGradient>
        <linearGradient id="deckSea" x2="0" y2="1"><stop stop-color="#235674"/><stop offset="1" stop-color="#082d47"/></linearGradient>
      </defs>
      <g stroke-linecap="round" fill="none">
        <path d="${track}" stroke="#653e32" stroke-width="32"/>
        <path d="${track}" stroke="url(#deckBrass)" stroke-width="29"/>
        <path d="${track}" stroke="url(#deckSea)" stroke-width="22"/>
        <path class="deck-sweet" stroke="#44ddbd" stroke-width="19" stroke-linecap="butt"/>
        <path d="${ticks}" stroke="#fff6ce" stroke-width="1.5"/>
        <path class="deck-limits" stroke="#fffbd6" stroke-width="3"/>
      </g>
      ${caps}
      <path d="M170 62l4 9 10 1-8 7 3 10-9-5-9 5 3-10-8-7 10-1z" fill="#ffdf65" stroke="#8b4f26" stroke-width="2"/>
      <g class="deck-float">
        <path d="M170 84l9 15-5 17h-8l-5-17z" stroke="#7f3929" stroke-width="3" fill="#fffde7" stroke-linejoin="round"/>
        <path d="M162 101h16l-4 13h-8z" fill="#ff6151"/>
        <circle cx="170" cy="121" r="5" fill="#ff6c57" stroke="#fff6d5" stroke-width="2"/>
      </g>
    </svg>` });
}

function tool(name, icon, title, activate) {
  return h('button', {
    class: 'deck-tool', ['data-fpk-' + name]: '', title, onclick: activate,
  }, emblem(icon), h('span'));
}

function labelTool(button, label, disabled) {
  setText(button.lastElementChild, label);
  setProperty(button, 'disabled', disabled);
}

function navigate(event) {
  if (event.code === 'Space' || event.code === 'Enter') {
    event.stopPropagation();
    return;
  }
  if (event.currentTarget.closest('[data-stage="unhook"]') && event.currentTarget.hasAttribute('data-fpk-actions')) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const list = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
  const index = list.indexOf(event.target.closest('button'));
  if (index < 0 || list.length < 2) return;
  event.preventDefault();
  event.stopPropagation();
  list[(index + (event.key === 'ArrowLeft' ? -1 : 1) + list.length) % list.length].focus({ preventScroll: true });
}

export class FishDeckHud {
  constructor(game) {
    this.game = game;
    this.prep = tool('prep', 'reel', 'P · 等鱼时备网三次攒一张极速签，有鱼时用签完成当前操作', () => game.onPrepAction());
    this.bell = tool('bell', 'bell', 'V · 提醒船长，有鱼时击掌让指针减速五秒', () => game.ringBell());
    this.sonar = tool('shears', 'sonar', '声呐聚鱼，收线时协助船长', () => game.useAbility());
    this.pending = h('span', { 'data-fpk-queue': '' });
    this.streak = h('span', { 'data-fpk-streak': '' });
    this.tools = h('div', { class: 'deck-tools fpk-head', onkeydown: navigate }, this.prep, this.bell, this.sonar);
    this.catch = h('div', { class: 'deck-catch', 'data-fpk-job': '' });
    this.dial = tideDial();
    this.dial.addEventListener('click', () => game.press('go'));
    this.float = this.dial.querySelector('.deck-float');
    this.turn = h('div', { class: 'deck-turn' },
      h('i', { class: 'deck-turn-clock', 'aria-hidden': 'true' }, emblem('arrow')), h('b'));
    this.step = h('span', { class: 'deck-count' });
    this.title = h('strong');
    this.hint = h('span', { class: 'deck-hint', 'data-fpk-hint': '' });
    this.actions = h('div', { class: 'deck-actions', 'data-fpk-actions': '', onkeydown: navigate });
    this.panel = h('div', { class: 'deck-hud', 'data-fpk-panel': 'fish' },
      this.catch, h('div', { class: 'deck-queue' }, this.pending, this.streak),
      this.tools, this.dial, this.turn,
      h('div', { class: 'deck-prompt', role: 'status', 'aria-atomic': 'true' },
        h('div', { class: 'deck-headline' }, this.step, this.title), this.hint),
      this.actions);
  }

  render() {
    const g = this.game;
    const focus = document.activeElement;
    const current = g.job ? g.stepInfo[g.step]?.id || 'sent' : 'idle';
    this.renderTools();
    this.renderCatch();
    // 房间快照可以比一次触摸更频繁。步骤没变就保留所有按键及焦点。
    const key = (g.job?.id || '') + '/' + current;
    if (this.panel.dataset.view !== key) this.enter(current, key);
    if (current === 'unhook') this.showDirection();
    const lost = (this.tools.contains(focus) && focus.disabled) || !focus?.isConnected;
    if (!lost || !g.playing || ui.modals > 0) return;
    const target = this.actions.querySelector('button') || this.tools.querySelector('button:enabled');
    target?.focus({ preventScroll: true });
  }

  renderTools() {
    const g = this.game;
    const cd = Math.ceil(g.room.state?.host?.shearsCd || 0);
    const jobs = Math.max(0, g.pending().length - (g.job ? 1 : 0));
    const prep = g.job ? `用签 ×${g.prepStamps}` : `备网 ${g.prepStamps}/2`;
    const bell = g.focusBuffT > 0 ? `默契 ${Math.ceil(g.focusBuffT)}s` : g.job ? '击掌' : '摇铃';
    labelTool(this.prep, prep, !g.playing || (!!g.job && g.prepStamps === 0));
    labelTool(this.bell, bell, !g.playing || g.bellCd > 0);
    labelTool(this.sonar, cd ? `冷却 ${cd}s` : '声呐助拉', !g.playing || cd > 0);
    setText(this.pending, jobs ? `另有 ${jobs} 条待接` : '');
    setText(this.streak, g.packStreak >= 2 ? `连携 ×${g.packStreak}` : '');
    if (!g.job) setText(this.hint, g.prepStamps >= 2 ? '极速签已备满，等船长的好消息' : `点备网攒极速签，已准备 ${g.prepHits}/3 次`);
  }

  renderCatch() {
    const job = this.game.job;
    const id = job?.id || '';
    if (this.catch.dataset.job === id) return;
    this.catch.dataset.job = id;
    this.catch.replaceChildren();
    if (!job) return;
    this.catch.append(
      h('img', { alt: '', src: fishIco(job.fish, job.king ? 'legendary' : '') }),
      h('span', {}, job.king ? '海湾鱼王' : '本次渔获', h('b', {}, job.len, h('small', {}, ' cm'))));
  }

  enter(id, key) {
    const g = this.game;
    const meter = g.meterFor(id);
    this.panel.dataset.view = key;
    this.panel.dataset.stage = id;
    this.step.hidden = !g.job || id === 'sent';
    setText(this.step, `${g.step + 1} / ${g.stepInfo.length}`);
    setText(this.title, g.job ? g.stepInfo[g.step]?.name || '收好啦' : '等鱼上船');
    if (g.job) setText(this.hint, GUIDES[id]);
    this.dial.hidden = !meter;
    if (!meter) setClass(this.panel, 'in-zone', false);
    this.turn.hidden = id !== 'unhook';
    if (meter) {
      const [a, b] = meter.zone;
      this.dial.querySelector('.deck-sweet').setAttribute('d', arc(a, b));
      this.dial.querySelector('.deck-limits').setAttribute('d',
        [a, b].map(p => `M${point(p, 152)}L${point(p, 178)}`).join(' '));
      this.showTiming(pingPong(g.stepT, meter.speed), meter.zone);
    }
    this.actions.replaceChildren(...this.controls(id));
  }

  showTiming(position, zone) {
    const hit = position >= zone[0] && position <= zone[1];
    setAttribute(this.float, 'transform', `rotate(${angle(position).toFixed(2)} 170 -64)`);
    setClass(this.panel, 'in-zone', hit);
  }

  showDirection() {
    const g = this.game;
    const next = g.unhooks[g.unhookAt];
    if (!next) return;
    setAttribute(this.turn, 'data-dir', next);
    setText(this.turn.lastElementChild, `向${ARROWS[next]} · ${g.unhookAt + 1}/3`);
    this.showDirectionTime(0);
    for (const button of this.actions.children) setClass(button, 'deck-guide', button.dataset.fpkAct === next);
  }

  showDirectionTime(fraction) {
    this.turn.style.setProperty('--turn-left', Math.max(0, 1 - fraction).toFixed(3) + 'turn');
  }

  action(key, label, art) {
    return h('button', {
      class: 'deck-act', 'data-fpk-act': key, 'aria-label': label,
      onclick: () => this.game.press(key),
    }, art, h('span', {}, label));
  }

  controls(id) {
    if (id === 'net' || id === 'measure') {
      const main = this.action('go', id === 'net' ? '抄网' : '定尺', emblem(id));
      main.append(h('kbd', {}, '空格'));
      return [main];
    }
    if (id === 'unhook') return Object.keys(ARROWS).map(dir => this.action(dir, '向' + ARROWS[dir], emblem('arrow')));
    if (id === 'hold') return DECK_HOLD_INFO.map((hold, i) => this.action('n' + (i + 1), hold.name, emblem(hold.id)));
    if (id === 'log') return this.game.names.map((fid, i) =>
      this.action('n' + (i + 1), FISH_NAMES.get(fid), h('img', { src: fishIco(fid), alt: '' })));
    return [];
  }
}
