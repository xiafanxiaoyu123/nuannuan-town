// 园长手记只保留当前面板和正在查看的设施。费用、完成条件、档位与领奖都来自真实园区。
import { audio } from '../../core/audio.js';
import { parkRideIcon, sceneryIcon } from '../../core/icons.js';
import { S, save } from '../../core/state.js';
import { h } from '../../core/util.js';
import { ui } from '../../ui/ui.js';
import { buildParkProject, launchParkTrial, parkAgenda, parkOpeningProjects, rideTrialModes } from '../../shared/park-opening.js';
import { claimChallenge, nextStarNeed, parkStar } from '../../shared/seaside-park.js';
import { openControl } from './park-control.js';

const SECTIONS = { build: '添设施', try: '试乘营业', goals: '里程碑' };
const TRIALS = { carousel: '旋转木马', balloon: '海上神射手' };
const STOPS = {
  ch_layout: ['调整布局', 'layout'], ch_street: ['布置商铺', 'build'], ch_scenery: ['自由造景', 'editor'],
  ch_ops: ['安排员工', 'shops'], ch_tracks: ['亲自试乘', 'try'], ch_empire: ['管理园区', 'all'],
};

function needs(crowd) {
  const visitors = crowd.visitors.filter(v => !v.gone);
  const count = (key, at) => visitors.filter(v => v[key] > at).length;
  const wants = { lemon: count('thirst', 0.45), candy: count('hunger', 0.45), comfort: count('toilet', 0.45), rest: count('tired', 0.55) };
  const lines = { lemon: '想喝水', candy: '想吃点心', comfort: '想用洗手间', rest: '想歇脚' };
  const first = Object.keys(wants).sort((a, b) => wants[b] - wants[a])[0];
  return { urgent: wants[first] ? first : null, text: wants[first] ? `${wants[first]} 位游客${lines[first]}` : '按预算添置，可随时改建' };
}

function tabs(entries, current, change, attr) {
  return h('div', { class: 'park-guide-tabs' }, Object.entries(entries).map(([id, name]) =>
    h('button', { class: 'bento-tile', [attr]: id, 'aria-pressed': String(id === current), onclick: () => change(id) }, name)));
}

function makeCard({ heading, img, title, stats, line, button, action, attrs, tone = 'pink' }) {
  return h('article', { class: 'park-guide-card', 'data-tone': tone },
    h('div', { class: 'park-guide-name' }, img && h('img', { alt: '', src: img }), h('b', {}, title), heading && h('small', {}, heading)),
    h('strong', {}, stats),
    h('p', {}, line),
    h('button', { ...attrs, class: 'btn sm bento-tile', onclick: action }, button));
}

export function openParkGuide(view, section, rideId = 'carousel') {
  if (view.ride || view.editor || view.dead) return;
  const guide = new ParkGuide(view, section || parkAgenda(view.park, view.samples).tab, rideId);
  guide.open();
}

class ParkGuide {
  constructor(view, tab, rideId) {
    this.view = view;
    this.tab = tab;
    this.ride = rideId === 'balloon' ? rideId : 'carousel';
    this.reprice = false;
    this.page = 0;
    this.root = h('div', { class: 'park-guide' });
  }

  open() {
    this.render();
    this.modal = ui.modal(this.root, { ribbon: '园长手记', cls: 'park-modal park-guide-modal' });
  }

  leave(action) {
    if (!this.modal || this.view.dead) return;
    this.modal.close();
    this.modal = null;
    action();
  }

  go(to) {
    if (SECTIONS[to]) {
      this.tab = to;
      this.page = 0;
      this.reprice = false;
      audio.sfx('tab');
      this.render();
      return;
    }
    if (to === 'layout') {
      this.leave(() => {
        this.view.openEditor('scenery');
        const needsMove = !Object.keys(this.view.park.ops?.layout || {}).length;
        this.view.editor?.setBuildTab(needsMove ? 'rides' : 'path');
      });
    } else if (to === 'editor') this.leave(() => this.view.openEditor('scenery'));
    else this.leave(() => openControl(this.view, to));
  }

  render(note = '') {
    const { park, samples, life } = this.view;
    const need = nextStarNeed(park);
    const star = need ? `距 ★${parkStar(park) + 1} 差 ${need - park.earned} 券` : '乐园满星';
    this.root.dataset.tab = this.tab;
    const page = this.tab === 'build' ? this.buildPage(park, samples, life.crowd)
      : this.tab === 'try' ? this.trialPage(park, samples) : this.goalsPage(park, samples);
    this.root.replaceChildren(
      h('div', { class: 'park-guide-head' },
        tabs(SECTIONS, this.tab, id => this.go(id), 'data-guide-tab'),
        h('span', {}, `${S.coins} 噗灵 · ${star}`)),
      h('div', { class: 'park-guide-line' },
        h('span', { role: 'status' }, note || page.text), page.extra),
      h('div', { class: 'park-guide-cards' }, page.cards));
  }

  buildPage(park, tracks, crowd) {
    const { urgent, text } = needs(crowd);
    const options = parkOpeningProjects(park, tracks).filter(project => !project.done);
    const priority = p => p.reason ? 3 : p.cost > S.coins ? 2 : p.id === urgent ? 0 : 1;
    const offset = this.page * 3;
    const cards = options.sort((a, b) => priority(a) - priority(b)).slice(offset, offset + 3).map(p => {
      const parts = [];
      if (p.addedPaths) parts.push(p.addedPaths + ' 格步道');
      if (p.extraItems?.includes('sv_bin')) parts.push('含分类桶');
      const short = p.cost > S.coins;
      return makeCard({
        title: p.name, img: sceneryIcon(p.icon), heading: parts.join(' · '),
        stats: p.reason ? '选址受限' : `${p.cost} 噗灵 · ${short ? '差 ' + (p.cost - S.coins) : '余 ' + (S.coins - p.cost)}`,
        line: p.reason || p.benefit, tone: p.id === urgent ? 'gold' : p.id === 'garden' ? 'pink' : 'mint',
        button: p.reason ? '换处建造' : short ? '查看分红' : '建' + p.name,
        attrs: { 'data-project': p.id },
        action: () => p.reason ? this.go('editor') : short ? this.go('all') : this.build(p),
      });
    });
    if (!cards.length) cards.push(makeCard({ title: '迎宾区已齐备', stats: '自由扩建', line: '挑选新店，更换涂装或规划步道。', button: '去建造', action: () => this.go('editor') }));
    const nextPage = () => { this.page = 1 - this.page; audio.sfx('tab'); this.render(); };
    return { text, cards, extra: h('div', { class: 'park-guide-tabs' },
      options.length > 3 && this.link(this.page ? '上一批' : '更多方案', nextPage),
      this.link('自己摆放', () => this.go('editor'))) };
  }

  build(p) {
    const v = this.view;
    const res = buildParkProject(S, p.id, p.cost, v.samples);
    if (!res.ok) { audio.sfx('error'); this.render(res.message); return; }
    v.rebuildScenery();
    v.refreshHub();
    save();
    audio.sfx('place');
    this.tab = 'try';
    this.render(`${res.name} −${res.cost} · ${v.park.ops ? '选档同步营业' : '选档后全园开售'}`);
  }

  trialPage(park, tracks) {
    const id = this.ride;
    const manual = park.ops?.prices?.[id] > 0;
    const details = id === 'carousel' ? '木马旋转' : '气球出场';
    const cards = rideTrialModes(park, id, tracks, this.reprice).map(mode => makeCard({
      title: mode.name + '档', heading: mode.active ? (park.ops ? '当前' : '默认') : '', img: parkRideIcon(id),
      stats: `票价 ${mode.ticket} · 眩晕 ${mode.nausea}`,
      line: `${details} ×${mode.pace} · 每轮磨损 +${mode.wear}`,
      tone: mode.active ? 'gold' : mode.id === 'gentle' ? 'mint' : 'pink',
      button: !park.ops ? '开售并试乘' : mode.active ? '按此档试乘' : '换档并试乘',
      attrs: { 'data-trial-sequence': mode.id },
      action: () => this.launch(id, mode),
    }));
    const pricing = this.reprice ? '采用建议价' : '保留当前定价';
    const text = !park.ops ? '选档后全园开售，游客上座收票' : manual ? '同步营业 · ' + pricing : '换档同步营业，票价随声望变化';
    return {
      cards, text,
      extra: h('div', { class: 'park-guide-tabs' },
        manual && this.link(this.reprice ? '保留原价' : '用建议价', () => { this.reprice = !this.reprice; this.render(); }),
        tabs(TRIALS, id, choice => { this.ride = choice; this.reprice = false; audio.sfx('tab'); this.render(); }, 'data-trial-ride')),
    };
  }

  launch(id, mode) {
    const v = this.view;
    if (v.life.show) { this.render('夜场大秀结束后可试乘'); return; }
    const res = launchParkTrial(S, id, mode.id, mode.ticket, v.samples, this.reprice);
    if (!res.ok) { this.render(res.message); return; }
    v.life.rebuildLinks();
    save();
    this.leave(() => v.startRide(id));
  }

  goalsPage(park, tracks) {
    const tasks = parkAgenda(park, tracks).tasks;
    const priority = task => task.done ? 0 : task.id === 'ch_tracks' ? 1 : 2;
    const cards = tasks.sort((a, b) => priority(a) - priority(b)).slice(0, 3).map(c => {
      const [label, to] = STOPS[c.id];
      return makeCard({
        title: c.name, stats: `${c.coins} 噗灵 · ${c.tickets} 奖券`, line: c.progress, tone: c.done ? 'gold' : 'mint',
        attrs: { 'data-guide-challenge': c.id }, button: c.done ? '领取奖励' : label,
        action: () => c.done ? this.collect(c.id) : this.go(to),
      });
    });
    if (!cards.length) cards.push(makeCard({ title: '里程碑已集齐', stats: '园长生涯', line: '提升净利、满意度与治安，挑战金牌园长。', button: '看生涯', action: () => this.go('links') }));
    return { cards, text: `累计获得 ${park.earned} 券 · 兑换不影响升星`, extra: this.link('全部挑战与生涯', () => this.go('links')) };
  }

  collect(id) {
    const res = claimChallenge(S, id, this.view.samples);
    if (!res.ok) { this.render(res.message); return; }
    this.view.refreshHub();
    save();
    audio.sfx('fanfare');
    this.render(`已领取 ${res.coins} 噗灵和 ${res.tickets} 奖券`);
  }

  link(text, action) {
    return h('button', { class: 'park-guide-link bento-tile', onclick: action }, text + ' ›');
  }
}
