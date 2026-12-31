// 糕点、夹心与打包进度来自联机工单。房间更新时保留正在按下的糖霜瓶和方向键。
import { h } from '../core/util.js';
import { app } from '../core/app.js';
import { ui } from '../ui/ui.js';
import { breadIco } from '../live/props.js';
import { BREADS } from '../live/data.js';
import { DECOR_FLAVORS, DECOR_BAGS, PIPE_TIME } from '../shared/bakery-decor.js';
import { setText, setClass, setProperty } from '../ui/components/presentation.js';
import { hudArt } from './hud-art.js';

const ARROWS = { left: '左', up: '上', down: '下', right: '右' };
const GUIDES = {
  idle: '面包还在烤，点备料攒极速签',
  glaze: '点糖霜，或拖到面包上',
  pipe: '依次挤出四朵奶油花',
  cut: '刀刃进入金线内时落刀',
  bag: '熟客装盒，普通客装袋',
  seal: '印章对准丝带中心时按下',
  sent: '打包好了，正在送往柜台',
};
const ILLUSTRATIONS = {
  berry: `<path d="M7 27Q8 11 24 17T41 27Q36 40 24 44Q10 39 7 27Z" fill="#fa5469" stroke="#a53948" stroke-width="2"/>
    <path d="M21 17Q14 13 9 17Q13 21 20 21L15 26Q22 26 25 20Q30 25 35 24L29 19Q37 20 39 14Q31 11 27 16L30 6L24 5Z" fill="#5b9d4f" stroke="#416434" stroke-width="2"/>
    <path d="M15 28l1 2m8-3v2m8-2-1 2m-8 5 1 2" fill="none" stroke="#ffe1b9" stroke-width="3"/>`,
  lemon: `<circle cx="24" cy="26" r="18" fill="#ffd23e" stroke="#c2842f" stroke-width="2"/>
    <circle cx="24" cy="26" r="13" fill="#ffdf63" stroke="#fffbdd" stroke-width="3"/>
    <path d="M11 26h26m-13-13v26m-9-4 18-18m-18 0 18 18" stroke="#fffbdd" stroke-width="2"/>
    <path d="M24 10Q23 0 9 4Q15 15 24 10" fill="#6fa952" stroke="#487c39" stroke-width="2"/>`,
  matcha: `<path d="M24 35Q22 12 42 8Q48 31 24 35Z" stroke="#2b7254" stroke-width="2.5" fill="#6fba68"/>
    <path d="M22 36Q2 35 5 16Q25 17 22 36Z" stroke="#428248" stroke-width="2.5" fill="#b4d663"/>
    <path d="M23 42Q25 28 35 18M14 25L24 38" stroke="#2b7254" stroke-width="3" fill="none"/>`,
  gift: `<path d="M24 19Q1 13 11 6Q18 1 24 18Q33 1 39 7Q46 15 24 19Z" fill="none" stroke="#e24b62" stroke-width="5"/>
    <path d="M8 18h32v25H8z" fill="#ffadb4" stroke="#97374d" stroke-width="2"/><path d="M5 16h38v9H5z" fill="#ffd5c9" stroke="#97374d" stroke-width="2"/>
    <path d="M20 16h8v27h-8z" fill="#dc445a"/>`,
  kraft: `<path d="M7 42 9 11l6 3 5-3 5 3 5-3 5 3 4-3 2 31Z" fill="#f9c879" stroke="#925531" stroke-width="2"/>
    <path d="M40 42h-8l3-28 4-3Z" fill="#ce843f"/><path d="M17 17Q15 3 24 3T31 17" fill="none" stroke="#925531" stroke-width="3"/>
    <path d="M22 35Q7 23 17 23L22 26Q35 15 28 30Z" fill="#f27864"/>`,
  cut: `<path d="M4 41Q4 30 14 21L28 9 36 19Q15 43 4 41Z" fill="#d9ebed" stroke="#753936" stroke-width="2.5"/>
    <path d="M10 37 31 17" stroke="white" stroke-width="3"/><path d="M24 14 36 4Q42 1 45 9L33 22Z" fill="#b16045" stroke="#753936" stroke-width="2.5"/>
    <circle cx="37" cy="11" r="2" fill="#fff3bc"/>`,
  seal: `<path d="M18 26C21 19 14 19 14 12a10 10 0 0 1 20 0c0 7-8 7-5 14" fill="#fa715a" stroke="#882d3b" stroke-width="2.5"/>
    <path d="M16 25h16l10 8v7H6v-7Z" fill="#ffc454" stroke="#8a442d" stroke-width="2.5"/>
    <path d="M8 43h32" fill="none" stroke="#e83e6d" stroke-width="3"/><path d="M19 10l3-3" stroke="white" stroke-width="3"/>`,
  arrow: '<path d="M8 25 24 9l16 16M24 10v30" fill="none" stroke="currentColor" stroke-width="6"/>',
};

function picture(name) {
  const body = ILLUSTRATIONS[name];
  if (!body) return hudArt(name);
  return h('i', { class: 'icing-art', 'aria-hidden': 'true',
    html: `<svg viewBox="0 0 48 48" stroke-linecap="round" stroke-linejoin="round" focusable="false">${body}</svg>` });
}

function navigate(event) {
  if (event.code === 'Space' || event.code === 'Enter') {
    event.stopPropagation();
    return;
  }
  if (event.currentTarget.hasAttribute('data-fpk-actions') && event.currentTarget.closest('[data-stage="pipe"]')) return;
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  const tools = [...event.currentTarget.querySelectorAll('button:enabled')];
  const i = tools.indexOf(event.target);
  if (i < 0 || tools.length < 2) return;
  event.preventDefault();
  event.stopPropagation();
  tools[(i + (event.key === 'ArrowRight' ? 1 : -1) + tools.length) % tools.length].focus({ preventScroll: true });
}

function assist(icon, name, title, onClick) {
  return h('button', { class: 'icing-assist', ['data-fpk-' + name]: '', title, onclick: onClick }, picture(icon), h('span'));
}

function setAssist(button, label, disabled) {
  setText(button.lastElementChild, label);
  setProperty(button, 'disabled', disabled);
}

function action(game, key, title, ...label) {
  return h('button', {
    class: 'icing-step', 'aria-label': title, 'data-fpk-act': key,
    onclick: () => game.press(key),
  }, ...label);
}

function choices(game, list, selected) {
  return list.map(({ id, name, color }, i) => {
    const match = id === selected;
    const tip = match ? name + '，推荐' : name;
    return action(game, 'n' + (i + 1), tip,
      h('span', { class: 'icing-swatch', style: { '--taste': color } }, picture(id)),
      h('span', {}, name.replace('牛皮纸袋', '纸袋').replace(/[粉金绿]霜$/, '霜')), h('kbd', {}, String(i + 1)),
      match && h('i', { class: 'icing-want', 'aria-hidden': 'true' }, '★'));
  });
}

function actionsFor(game, stage) {
  switch (stage) {
    case 'glaze': return choices(game, DECOR_FLAVORS, game.job.want);
    case 'bag': return choices(game, DECOR_BAGS, game.job.vip ? 'gift' : 'kraft');
    case 'pipe': return Object.entries(ARROWS).map(([key, label]) =>
      action(game, key, '向' + label + '挤花', picture('arrow'), h('span', {}, '向' + label)));
    case 'cut':
    case 'seal': {
      const label = stage === 'cut' ? '落刀' : '盖章';
      return [action(game, 'go', label, picture(stage), h('span', {}, label), h('kbd', {}, '空格'))];
    }
    default: return [];
  }
}

export class BakeryDecorHud {
  constructor(game) {
    this.game = game;
    this.prep = assist('dash', 'prep', 'P · 等单时备料，三次攒一签。有面包时用签快速完成当前工序', () => game.onPrepAction());
    this.bell = assist('bell', 'bell', 'V · 摇铃提醒房主，有面包时击掌减慢操作节奏', () => game.ringBell());
    this.mist = assist('splash', 'shears', '水雾帮房主给过热的烤炉降温', () => game.useAbility());
    this.tools = h('div', { class: 'icing-tools fpk-head', onkeydown: navigate }, this.prep, this.bell, this.mist);
    this.order = h('div', { class: 'icing-order', 'data-fpk-job': '' });
    this.queue = h('span', { 'data-fpk-queue': '' });
    this.streak = h('span', { 'data-fpk-streak': '' });
    this.step = h('strong');
    this.hint = h('span', { 'data-fpk-hint': '' });
    this.actions = h('div', { class: 'icing-actions', 'data-fpk-actions': '', onkeydown: navigate });
    this.challenge = h('div', { class: 'icing-pipe' });
    this.aim = h('div', { class: 'icing-aim', 'aria-hidden': 'true' }, h('i'));
    this.props = h('div', { class: 'icing-objects', 'aria-hidden': 'true' });
    this.panel = h('div', { class: 'icing-hud', 'data-fpk-panel': 'bakery' },
      h('div', { class: 'icing-docket' }, this.order, this.queue, this.streak),
      this.tools, this.aim, this.props,
      h('div', { class: 'icing-rail' },
        h('div', { class: 'icing-prompt', role: 'status', 'aria-atomic': 'true' }, this.step, this.hint),
        this.challenge, this.actions));
  }

  render() {
    const g = this.game;
    const focus = document.activeElement;
    const stage = g.job ? g.stepInfo[g.step]?.id || 'sent' : 'idle';
    this.refreshTools();
    const key = (g.job?.id || '') + '/' + stage;
    if (this.panel.dataset.view !== key) this.showStage(stage, key);
    if (stage === 'pipe') this.showPipe();
    const lostFocus = (this.tools.contains(focus) && focus.disabled) || !focus?.isConnected;
    if (!lostFocus || !g.playing || ui.modals > 0) return;
    const target = this.actions.querySelector('button') || this.tools.querySelector('button:enabled');
    target?.focus({ preventScroll: true });
  }

  refreshTools() {
    const g = this.game;
    const cd = Math.ceil(g.room.state?.host?.shearsCd || 0);
    const pending = Math.max(0, g.pending().length - (g.job ? 1 : 0));
    setText(this.queue, pending ? '等候 ' + pending + ' 份' : '');
    setText(this.streak, g.packStreak > 1 ? '连携 ×' + g.packStreak : '');
    const prepLabel = g.job ? '用签 ×' + g.prepStamps : (g.prepStamps === 2 ? '已备满' : '备料 ' + g.prepHits + '/3');
    setAssist(this.prep, prepLabel, !g.playing || (!!g.job && !g.prepStamps));
    const bellLabel = g.focusBuffT > 0 ? '默契 ' + Math.ceil(g.focusBuffT) + 's' : (g.job ? '击掌' : '摇铃');
    setAssist(this.bell, bellLabel, !g.playing || g.bellCd > 0);
    setAssist(this.mist, cd ? '降温 ' + cd + 's' : '喷水雾', !g.playing || cd > 0);
    if (!g.job) setText(this.order, '极速签 ' + g.prepStamps + '/2');
  }

  showStage(stage, key) {
    const g = this.game;
    this.panel.dataset.stage = stage;
    this.panel.dataset.view = key;
    setClass(this.panel, 'aligned', false);
    setText(this.step, g.job ? g.stepInfo[g.step]?.name || '已封好' : '等面包出炉');
    setText(this.hint, GUIDES[stage]);
    this.aim.hidden = !g.meterFor(stage);
    this.actions.replaceChildren(...actionsFor(g, stage));
    this.props.replaceChildren();
    this.captions = [];
    if (stage === 'glaze') this.labelProps(g.glazeProps, DECOR_FLAVORS.map(f => f.name.slice(0, 2)));
    if (stage === 'bag') this.labelProps(g.bagProps, DECOR_BAGS.map(b => b.name));
    if (stage === 'pipe') this.labelProps([g.pipingBag], ['挤花'], 0.42);
    this.challenge.replaceChildren();
    if (!g.job) return;
    if (stage === 'pipe') {
      this.challenge.replaceChildren(...g.pipes.map(dir => h('i', { 'data-dir': dir }, picture('arrow'))));
    }
    const flavor = DECOR_FLAVORS.find(f => f.id === g.job.want);
    const breadName = BREADS.find(b => b.id === g.job.bread)?.name || '新鲜面包';
    this.order.replaceChildren(
      h('img', { src: breadIco(g.job.bread), alt: '' }),
      h('div', {}, h('b', {}, breadName, g.job.vip && h('em', {}, '熟客')), h('span', {}, flavor?.name || '口味任选')));
  }

  labelProps(objects, titles, front = 0) {
    this.captions = objects.map((obj, i) => {
      const el = h('span', { class: 'bk-caption' }, titles[i]);
      this.props.append(el);
      const anchor = obj.position.clone();
      anchor.z += front;
      return { el, anchor };
    });
    this.placeProps();
  }

  placeProps() {
    for (const { el, anchor } of this.captions || []) {
      const at = app.project(anchor, this.game.camera);
      el.style.transform = `translate(${Math.round(at.x)}px,${Math.round(at.y)}px) translate(-50%, 1.2vh)`;
    }
  }

  showPipe() {
    const g = this.game;
    const active = g.pipes[g.pipeAt];
    const step = g.pipeAt + 1;
    setText(this.hint, '向' + ARROWS[active] + '挤花 · ' + step + '/' + g.pipes.length);
    [...this.challenge.children].forEach((cue, i) => {
      setClass(cue, 'piped', i < g.pipeAt);
      setClass(cue, 'now', i === g.pipeAt);
    });
    for (const key of this.actions.children) setClass(key, 'next', key.dataset.fpkAct === active);
    this.showDeadline(0);
  }

  showDeadline(seconds) {
    const remaining = Math.max(0, 1 - seconds / PIPE_TIME);
    this.challenge.style.setProperty('--time', remaining.toFixed(3));
  }

  showAim(left, right, aligned) {
    this.aim.style.cssText = `left:${left.x.toFixed(1)}px;top:${left.y.toFixed(1)}px;width:${(right.x - left.x).toFixed(1)}px`;
    setClass(this.panel, 'aligned', aligned);
  }
}
