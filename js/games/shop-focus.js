// 每局只追踪一项手艺。常规关复用本店的试炼计数，选了主题则优先呈现印章条件。
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';

const TRIAL_LABELS = {
  cafe: { served: '待客', craftCount: '精修', toppingServed: '顶料', maxCombo: '连击' },
  flower: { totalMatched: '集花', delivered: '交花', specialsMade: '特效花', weeded: '除草', dewsCleared: '晨露', cascadeWaves: '连消' },
  bakery: { perfect: '金炉', glaze: '糖霜', thermal: '余温', filled: '注馅', preorder: '预订', served: '交单' },
  fish: { caught: '钓鱼', quick: '快钩', perfect: '顺拉', treasure: '秘宝' },
  tailor: { perfect: '精准', combo: '连击', long: '长针', gold: '金线', garment: '成衣' },
  bistro: { served: '出餐', synergy: '合璧', washed: '洗盘', bestCombo: '连送', throws: '抛投', safeServed: '不糊锅', dodgeServed: '避撞', beltServed: '回转' },
};

export class ShopFocus {
  constructor(game) {
    const theme = game.shiftTheme;
    const trial = game.stageTrialStatus();
    const metric = game.director?.trial?.metric || game.director?.trialKind || game.curriculum?.trialKind || game.k?.trial?.metric;
    this.label = theme?.label || TRIAL_LABELS[game.id]?.[metric] || '试炼';
    this.target = theme?.target || trial.goal || trial.target;
    this.detail = theme ? `${theme.name} · ${theme.goal}，过关盖章` : (trial.label || trial.title);
    this.valueEl = h('b');
    this.tagEl = h('span', {}, this.label);
    this.el = h('div', {
      class: 'gfocus', title: this.detail, role: 'progressbar',
      'aria-valuemin': '0', 'aria-valuemax': String(this.target), 'aria-label': this.detail,
      'data-shop-focus': theme?.id || 'trial',
    }, this.tagEl, this.valueEl);
    this.nextRead = 0;
    this.paint(0);
  }

  read(game) {
    const value = game.shiftTheme ? game.shiftCount : trialCount(game);
    return Math.min(value, this.target);
  }

  update(game) {
    // 多数工坊在一次手势末尾同时更新分数和试炼，等 tick 完成后统一读取。
    if (this.current >= this.target || game.elapsed < this.nextRead) return;
    this.nextRead = game.elapsed + 0.15;
    const count = this.read(game);
    if (count === this.current) return;
    this.paint(count);
    if (this.current === this.target) {
      this.el.classList.add('complete');
      this.tagEl.textContent = '✓ ' + this.label;
      audio.sfx('good');
    }
  }

  paint(value) {
    this.current = value;
    this.el.setAttribute('aria-valuenow', String(value));
    this.el.style.setProperty('--focus-progress', (value / this.target * 100).toFixed(1) + '%');
    this.valueEl.textContent = `${value}/${this.target}`;
  }
}

function trialCount(game) {
  const trial = game.stageTrialStatus();
  if (trial.done) return trial.goal || trial.target;
  return trial.cur ?? trial.current ?? 0;
}
