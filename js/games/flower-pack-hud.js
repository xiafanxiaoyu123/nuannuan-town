// 花枝号码随实际模型投影移动，计时沿用联机规则。局内刷新只更新有变化的文字与道具。
import { THREE } from '../core/kit.js';
import { h } from '../core/util.js';
import { ui } from '../ui/ui.js';
import { setText, setAttribute, setClass, setProperty } from '../ui/components/presentation.js';
import { PACK_CARDS, PACK_PREFER_WRAP, FOLD_TIME, pingPong } from '../shared/flower-pack.js';
import { flowerTileArt } from './flower-tiles.js';
import { hudArt } from './hud-art.js';

const OCCASION = { birthday: '生日', visit: '探望', confess: '告白' };
const PAPERS = { paper: '素纸', box: '缎带礼盒' };
const NOTES = {
  birthday: ['生日卡', 'sunflower'], visit: ['康复卡', 'lavender'], confess: ['心意卡', 'rose'],
};
const DIRECTIONS = { left: '左', up: '上', right: '右' };
const GUIDES = {
  trim: '剪刀对齐虚线时修剪', choose: '按心愿挑一款包装', tie: '蝴蝶结对准金扣时系紧',
  card: '挑一张合适的祝福卡', sent: '花礼正在送往柜台',
};

function navigate(event) {
  if (event.key === ' ' || event.key === 'Enter') {
    event.stopPropagation();
    return;
  }
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if (event.currentTarget.querySelector('[data-fpk-act="left"]')) return;
  const list = [...event.currentTarget.querySelectorAll('button:enabled')];
  const index = list.indexOf(event.target.closest('button'));
  if (index < 0 || list.length < 2) return;
  event.preventDefault();
  event.stopPropagation();
  list[(index + (event.key === 'ArrowLeft' ? -1 : 1) + list.length) % list.length].focus({ preventScroll: true });
}

function tool(id, image, title, use) {
  return h('button', { ['data-fpk-' + id]: '', title, onclick: use }, hudArt(image), h('span'));
}

function updateTool(button, text, disabled) {
  setText(button.lastElementChild, text);
  setProperty(button, 'disabled', disabled);
}

export class FlowerPackHud {
  constructor(game) {
    this.game = game;
    this.anchor = new THREE.Vector3();
    this.prep = tool('prep', 'clover', 'P · 备花三次攒一枚极速签，来单后可用签完成当前操作', () => game.onPrepAction());
    this.bell = tool('bell', 'bell', 'V · 提醒房主，接单后击掌让指针减速五秒', () => game.ringBell());
    this.shears = tool('shears', 'cut', '共用金剪，为搭档清理花田', () => game.useAbility());
    this.cooldown = h('small');
    this.shears.prepend(this.cooldown);
    this.tools = h('div', { class: 'florist-tools fpk-head', onkeydown: navigate }, this.prep, this.bell, this.shears);
    this.queue = h('span', { 'data-fpk-queue': '' });
    this.streak = h('span', { 'data-fpk-streak': '' });
    this.order = h('div', { class: 'florist-order', 'data-fpk-job': '' });
    this.title = h('strong');
    this.hint = h('span', { 'data-fpk-hint': '' });
    this.actions = h('div', { class: 'florist-actions', 'data-fpk-actions': '', onkeydown: navigate });
    this.panel = h('div', { class: 'florist', 'data-fpk-panel': 'flower' },
      this.order, h('div', { class: 'florist-queue' }, this.queue, this.streak),
      h('div', { class: 'florist-lesson', role: 'status', 'aria-atomic': 'true' }, this.title, this.hint),
      this.tools, this.actions);
  }

  render() {
    const g = this.game;
    const oldFocus = document.activeElement;
    this.refreshTray();
    const phase = g.job ? g.stepInfo[g.step]?.id || 'sent' : 'idle';
    const id = phase === 'wrap' && !g.wrapChosen ? 'choose' : phase;
    const signature = [g.job?.id || '', id, id === 'arrange' ? g.picked : 0].join('/');
    // 房间会在按下、抬起之间刷新；仅实际换工具时替换按钮。
    if (this.panel.dataset.recipe !== signature) this.enter(id, signature);
    this.refreshGuide(id);
    const lost = (this.tools.contains(oldFocus) && oldFocus.disabled) || !oldFocus?.isConnected;
    if (lost && g.playing && ui.modals === 0) {
      const next = this.actions.querySelector('button') || this.tools.querySelector('button:enabled');
      next?.focus({ preventScroll: true });
    }
  }

  refreshTray() {
    const g = this.game;
    const cd = Math.ceil(g.room.state?.host?.shearsCd || 0);
    const queue = Math.max(0, g.pending().length - (g.job ? 1 : 0));
    updateTool(this.prep, g.job ? '用签 ×' + g.prepStamps : '备花 ' + g.prepStamps + '/2', !g.playing || (!!g.job && !g.prepStamps));
    updateTool(this.bell, g.focusBuffT > 0 ? '默契 ' + Math.ceil(g.focusBuffT) + 's' : g.job ? '击掌' : '摇铃', !g.playing || g.bellCd > 0);
    updateTool(this.shears, '金剪', !g.playing || cd > 0);
    setText(this.cooldown, cd ? '冷却 ' + cd + 's' : '');
    setText(this.queue, queue ? '另有 ' + queue + ' 份待包' : '');
    setText(this.streak, g.packStreak >= 2 ? '连携 ×' + g.packStreak : '');
  }

  refreshGuide(id) {
    const g = this.game;
    if (id === 'idle') {
      setText(this.hint, g.prepStamps >= 2 ? '极速签已满，等花材送来' : '点备花攒极速签 · ' + g.prepHits + '/3');
    }
    if (id === 'arrange') {
      const hint = g.picked ? '把配花放到主花两边' : '先点一枝主花放中间';
      setText(this.hint, hint + (g.mistakes ? ' · 放错 ' + g.mistakes + ' 次' : ''));
    }
    if (id !== 'wrap') return;
    const direction = g.folds[g.foldAt];
    if (!direction) return;
    setText(this.hint, '向' + DIRECTIONS[direction] + '折 · 第 ' + (g.foldAt + 1) + ' 折');
    for (const arrow of this.actions.children) setClass(arrow, 'is-lit', arrow.dataset.fpkAct === direction);
    this.foldTime(g.stepT);
  }

  enter(id, signature) {
    const g = this.game;
    this.panel.dataset.recipe = signature;
    this.panel.dataset.stage = id;
    this.order.replaceChildren();
    if (g.job) {
      const image = flowerTileArt[g.stems[0].t];
      this.order.append(image ? h('img', { src: image, alt: '' }) : hudArt('clover'),
        h('div', {}, h('b', {}, g.job.who || '小镇居民', ' · ', OCCASION[g.job.use]),
          h('small', {}, '偏爱', PAPERS[PACK_PREFER_WRAP[g.job.use]])));
    }
    setText(this.title, g.job ? g.stepInfo[g.step]?.name || '花礼完成' : '等花上桌');
    if (GUIDES[id]) setText(this.hint, GUIDES[id]);
    this.actions.replaceChildren(...this.controls(id));
    if (id === 'arrange') this.alignStems();
    const meter = g.meterFor(id);
    if (meter) this.showTiming(pingPong(g.stepT, meter.speed), meter.zone);
    else setClass(this.panel, 'in-zone', false);
  }

  pin(element, model, y, z) {
    const point = this.anchor.set(0, y, z);
    model.localToWorld(point);
    point.project(this.game.camera);
    element.style.left = ((point.x + 1) * 50).toFixed(2) + '%';
    element.style.top = ((1 - point.y) * 50).toFixed(2) + '%';
  }

  alignStems() {
    const g = this.game;
    for (const button of this.actions.children) {
      this.pin(button, g.stemEls[button.dataset.stem], -.28, 0);
    }
  }

  showTiming(position, zone) {
    const target = this.actions.firstElementChild;
    const hit = position >= zone[0] && position <= zone[1];
    this.pin(target, this.game.holder, .12, .37);
    target.style.setProperty('--travel', (position * 100).toFixed(2) + '%');
    setClass(this.panel, 'in-zone', hit);
  }

  foldTime(elapsed) {
    this.actions.style.setProperty('--fold-time', (Math.max(0, 1 - elapsed / FOLD_TIME)).toFixed(3) + 'turn');
  }

  action(key, title, ...parts) {
    return h('button', { 'data-fpk-act': key, 'aria-label': title, onclick: () => this.game.press(key) }, ...parts);
  }

  controls(id) {
    const g = this.game;
    if (id === 'arrange') return g.arrangeChoices().map((idx, k) => {
      const name = g.stems[idx].kind === 'main' ? '主花' : '配花';
      const button = this.action('n' + (k + 1), name + (k + 1),
        h('span', {}, h('kbd', {}, k + 1), h('b', {}, name)));
      button.dataset.stem = idx;
      return button;
    });
    if (id === 'choose') return Object.entries(PAPERS).map(([key, name], i) => {
      const label = (key === 'box' ? '礼盒' : name) + (PACK_PREFER_WRAP[g.job.use] === key ? ' ★' : '');
      return this.action('n' + (i + 1), label, h('kbd', {}, i + 1), h('i', { class: 'florist-paper' }), h('b', {}, label));
    });
    if (id === 'wrap') return Object.entries(DIRECTIONS).map(([key, label]) =>
      this.action(key, '向' + label + '折', h('i', { class: 'florist-arrow' }), h('b', {}, '向' + label + '折')));
    if (id === 'card') return PACK_CARDS.map((card, i) => {
      const [name, flower] = NOTES[card.id];
      const button = this.action('n' + (i + 1), name + ' · ' + card.text,
        h('kbd', {}, i + 1), h('img', { src: flowerTileArt[flower], alt: '' }), h('b', {}, name));
      button.title = card.text;
      return button;
    });
    if (id !== 'trim' && id !== 'tie') return [];
    const trim = id === 'trim';
    const [start, end] = g.meterFor(id).zone;
    const target = h('button', { class: trim ? 'florist-cut' : 'florist-ribbon', 'aria-label': trim ? '剪花枝' : '系丝带',
      style: { '--start': start * 100 + '%', '--span': (end - start) * 100 + '%' }, onclick: () => g.press('go') },
      h('i', { class: 'florist-center' }), h('i', { class: 'florist-marker' }, trim ? hudArt('cut') : null),
      h('b', { class: 'florist-target-name' }, trim ? '剪花枝' : '系丝带'));
    const title = trim ? '修剪' : '系紧';
    return [target, this.action('go', title, trim ? hudArt('cut') : h('i', { class: 'florist-marker' }),
      h('b', {}, title), h('kbd', {}, '空格'))];
  }
}
