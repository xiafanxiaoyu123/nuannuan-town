// 牧场的过法、手作台、个体纪念与陪坐界面。规则在 shared/ranch-life.js，保存走 core/homestead-actions.js。
import { S } from '../core/state.js';
import { applyRanchAction } from '../core/homestead-actions.js';
import { RANCH_GOODS, ranchLife, canChangeRanchWay, goodCost, animalBonds } from '../shared/ranch-life.js';
import { RANCH_PLANS, PROCESSING_ROUTES, ANIMAL_MILESTONES, animalMilestones, companyLog } from './homestead-animal-play.js';

const art = body => `<svg viewBox="0 0 80 64" aria-hidden="true">${body}</svg>`;
const ART = {
  butter: art('<path d="M10 40h60l-5 12H15Z" fill="#cfe3ee" stroke="#8fb0c4" stroke-width="3" stroke-linejoin="round"/><path d="M20 24l34-6 8 8v14H20Z" fill="#ffe38a" stroke="#d9a93c" stroke-width="3" stroke-linejoin="round"/><path d="M20 26l34-6 8 7-34 6Z" fill="#fff2bd"/><path d="M42 22v18" stroke="#d9a93c" stroke-width="2.5" stroke-dasharray="3 4"/>'),
  mayo: art('<path d="M26 20h28v6q6 3 6 10v14q0 6-6 6H26q-6 0-6-6V36q0-7 6-10Z" fill="#fff7dc" stroke="#cbb27a" stroke-width="3"/><rect x="24" y="10" width="32" height="11" rx="4" fill="#f4a4bc" stroke="#d17a96" stroke-width="3"/><ellipse cx="40" cy="41" rx="10" ry="8" fill="#fff" stroke="#e2cf9f" stroke-width="2"/><circle cx="40" cy="41" r="4.5" fill="#ffc64d"/>'),
  cloth: art('<path d="M12 24q14-10 28 0t28 0v26q-14 10-28 0t-28 0Z" fill="#e6d7f7" stroke="#a98ccc" stroke-width="3" stroke-linejoin="round"/><path d="M12 33q14-10 28 0t28 0M12 42q14-10 28 0t28 0" fill="none" stroke="#c7b0e4" stroke-width="3"/><path d="M26 21v28M54 27v28" stroke="#c7b0e4" stroke-width="2.5"/>'),
  cheese: art('<path d="M10 40 58 14q12 6 12 20v18H10Z" fill="#ffd769" stroke="#d39a2f" stroke-width="3" stroke-linejoin="round"/><path d="M10 40h60" stroke="#d39a2f" stroke-width="3"/><circle cx="28" cy="46" r="3.5" fill="#e9b23f"/><circle cx="50" cy="28" r="4.5" fill="#e9b23f"/><circle cx="55" cy="46" r="3" fill="#e9b23f"/>'),
  yogurt: art('<path d="M22 18h36l-5 38H27Z" fill="#fff" stroke="#a9bcd0" stroke-width="3" stroke-linejoin="round"/><ellipse cx="40" cy="18" rx="19" ry="6" fill="#fff8f0" stroke="#a9bcd0" stroke-width="3"/><circle cx="34" cy="16" r="3" fill="#e5637f"/><circle cx="43" cy="18" r="3" fill="#e5637f"/><path d="M27 34h26" stroke="#f4a4bc" stroke-width="5"/>'),
  self_sufficient: art('<path d="M40 58V22" stroke="#8a9d4c" stroke-width="4" stroke-linecap="round"/><path d="M40 26q-12-2-12-14 12 1 12 14Zm0 0q12-2 12-14-12 1-12 14Zm0 15q-13-1-14-14 13 1 14 14Zm0 0q13-1 14-14-13 1-14 14Z" fill="#f2c95a" stroke="#c8952c" stroke-width="2.5" stroke-linejoin="round"/>'),
};
ART.small_dairy = ART.butter; ART.fiber_studio = ART.cloth;
const STAMP = {
  first_touch: '<path d="M12 21C5 15 3 11 3 8a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 8c0 3-2 7-9 13Z"/>',
  first_best: '<path d="m12 2 3 6.4 7 .9-5.1 4.9 1.3 7L12 17.8 5.8 21.2l1.3-7L2 9.3l7-.9Z"/>',
  first_company: '<path d="M4 11h16v5H4zM6 16v5M18 16v5M6 11V6h12v5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>',
  first_walk: '<ellipse cx="12" cy="16" rx="5" ry="4.2"/><circle cx="5.5" cy="10.5" r="2.2"/><circle cx="9.8" cy="6" r="2.3"/><circle cx="14.6" cy="6" r="2.3"/><circle cx="18.6" cy="10.5" r="2.2"/>',
};

export function createRanchLife(ctx) {
  const { h, button, small, title, itemName, rules, act, notify, secondary, usable, available, animalIcon, useIngredients } = ctx;
  const picture = (id, cls = 'hs-good-art') => { const el = h('span', { class: cls }); el.innerHTML = ART[id]; return el; };
  /** 三种过法：点图选，选中的亮起。当天定下后其余两张收起光泽。 */
  function wayCard() {
    const life = ranchLife(S), open = canChangeRanchWay(S);
    return h('article', { class: 'hs-journal-block', 'data-ranch-ways': life.way || 'none' }, h('h4', {}, '牧场怎么过'),
      h('div', { class: 'hs-way-row', role: 'group', 'aria-label': '牧场怎么过' }, RANCH_PLANS.map(plan => {
        const on = life.way === plan.id;
        return h('button', { type: 'button', class: `hs-way${on ? ' on' : ''}`, 'data-ranch-way': plan.id, 'aria-pressed': String(on), disabled: !on && !open,
          onclick: e => { if (!on && e.currentTarget.isConnected && act({ type: 'way', way: plan.id }).ok) notify(`${plan.name}：${plan.good}`); } },
        picture(plan.id, 'hs-way-art'), h('b', {}, plan.name));
      })),
      small(life.way ? RANCH_PLANS.find(plan => plan.id === life.way).good + (open ? '。' : '。明天可以换一种。') : '选一种，每天可以换一次。'));
  }
  function bondCard(plan) {
    const housed = plan.rows.filter(row => row.housed).map(row => S.homestead.animals.find(a => a.id === row.id)).filter(Boolean);
    const { pairs, line } = animalBonds(housed);
    // 每天换一对看，不用抽签，也不占存档
    const at = pairs.length ? Number(rules.homesteadDay(Date.now()).replace(/-/g, '')) % pairs.length : 0;
    return h('article', { class: 'hs-journal-block', 'data-ranch-bonds': String(pairs.length) }, h('h4', {}, '它们今天'),
      small(pairs.length ? pairs[at].line : line), pairs.length > 1 && small(pairs[(at + 1) % pairs.length].line),
      pairs.length > 0 && small('一起放到草地上，就能看到它们互相走近。'));
  }

  function tile({ id, name, cost, have, stock, stockText, onclick, disabled }) {
    return h('button', { type: 'button', class: `hs-good${disabled ? '' : ' ready'}`, 'data-good': id, disabled,
      onclick: e => e.currentTarget.isConnected && onclick(), 'aria-label': `做${name}，${cost}，现有 ${have}` },
      picture(id), h('b', {}, name), h('small', {}, cost), stock > 0 && h('i', { class: 'hs-good-stock' }, String(stock)), h('em', {}, stockText));
  }
  /** 手作台：点成品图就做一份。鲜奶、蛋、绒毛共用一张台面。 */
  function workshop(reserve) {
    const milk = usable('milk'), life = ranchLife(S);
    const hint = reserve?.need('milk') ? `${reserve.name}要留 ${reserve.need('milk')} 份鲜奶。` : '';
    const goods = Object.values(RANCH_GOODS).map(good => {
      const have = good.from.reduce((sum, id) => sum + usable(id), 0), need = goodCost(S, good.id);
      const label = PROCESSING_ROUTES.find(route => route.output === (good.id === 'butter' ? '黄油' : good.id === 'mayo' ? '蛋黄酱' : '布料'));
      const make = () => useIngredients({ type: 'craft', good: good.id });
      return tile({ id: good.id, name: good.name, cost: `${label.input} ${Math.min(have, 99)}/${need}`, have, stock: life.goods[good.id], stockText: `带去${good.shopName}`, onclick: make, disabled: have < need });
    });
    const process = (id, need) => tile({ id, name: itemName(id), cost: `鲜奶 ${Math.min(milk, 99)}/${need}`, have: milk, stock: available(id), stockText: '家里做菜', disabled: milk < need,
      onclick: () => useIngredients({ type: 'process', item: id, count: 1 }) });
    const cheese = process('cheese', 2), yogurt = process('yogurt', 1);
    cheese.dataset.processItem = 'cheese'; yogurt.dataset.processItem = 'yogurt';
    return h('section', { class: 'hs-process bento-row-card', 'data-ranch-workshop': '' }, title('手作台', `点一下做一份。${hint}`),
      h('div', { class: 'hs-goods' }, cheese, yogurt, goods));
  }

  /** 个体纪念：四枚印章，得到的上色。 */
  function stamps(id) {
    const marks = ranchLife(S).marks[id] || {}, view = animalMilestones({ milestones: Object.fromEntries(ANIMAL_MILESTONES.map(item => [item.id, marks[item.id] ? 1 : 0])) });
    return h('div', { class: 'hs-animal-milestones', 'data-animal-marks': String(view.done.length), 'aria-label': view.line }, view.list.map(item => {
      const el = h('span', { class: `hs-animal-milestone${item.got ? ' on' : ''}`, title: item.got ? `${item.line} · ${marks[item.id]}` : item.line });
      const ico = h('i', {}); ico.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${STAMP[item.id]}</svg>`;
      el.append(ico, item.name); return el;
    }));
  }
  function markToast(result) {
    for (const mark of result.marks || []) {
      const animal = S.homestead.animals.find(a => a.id === mark.animalId), item = ANIMAL_MILESTONES.find(row => row.id === mark.key);
      if (animal && item) notify(`${animal.name}的手账多了一页：${item.name}`);
    }
  }

  /** 陪坐：不产出，不催促。坐满 5 秒才记，关掉就是起身。 */
  function openSit(id, onDone) {
    const animal = S.homestead.animals.find(a => a.id === id); if (!animal) return;
    const began = performance.now(), mark = ranchLife(S).marks[id] || {}, log = companyLog({ sits: mark.sits, minutes: mark.minutes });
    const time = h('span', { class: 'hs-sit-time', 'aria-live': 'off' }, '0:00');
    const quote = h('p', {}, log.quote);
    const content = h('div', { class: 'hs-sit', 'data-animal-sit': id }, h('img', { src: animalIcon(animal.kind, animal.look), alt: animal.name }), quote, time,
      button('起身', () => modal.close(true), 'primary'), small(log.line));
    const LINES = ['它把下巴搁在你鞋边，没打算起来。', '风从栏杆那边过来，它的耳朵动了一下。', '它打了个小小的哈欠，又靠近了一点。', '你们都没说话，这样就很好。'];
    const timer = setInterval(() => {
      const s = Math.floor((performance.now() - began) / 1000); time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (s && s % 12 === 0) quote.textContent = LINES[(s / 12 + 3) % LINES.length];
    }, 1000);
    const source = S;
    const modal = secondary(content, { onClose: () => {
      clearInterval(timer);
      if (source !== S) return;
      const result = applyRanchAction({ type: 'sit', animalId: id, seconds: (performance.now() - began) / 1000 });
      if (result.ok && result.mark) markToast({ marks: [{ animalId: id, key: result.mark }] });
      onDone?.(); if (ctx.panel) ctx.render();
    } });
  }
  return { wayCard, bondCard, workshop, stamps, markToast, openSit };
}
