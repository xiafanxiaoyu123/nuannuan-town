// 把真实照料、备餐和当天请求排在同一本牧场手账里。所有按钮复用家园门面的动作。
import { S } from '../core/state.js';
import { getLifeDiscoveries } from '../shared/life-discoveries.js';
import { walkSpeciesMove } from '../shared/animal-walk.js';
import { ranchLife } from '../shared/ranch-life.js';
import { animalCarePlan } from '../shared/animal-care-plan.js';

const TASK_LABEL = { house: '安排住处', collect: '亲手收获', pet: '陪伴梳毛', feed: '亲手喂食' };

export function careHint(row) {
  if (row.action === 'house') return `摆好${row.home.name}，就能住下来。`;
  if (row.action === 'pet' && row.ready === 4) return '先梳毛，再收取。下一份正常饲料就会产出优选。';
  if (row.action === 'collect') return row.needed ? `备餐还缺 ${row.needed} 份，已可收 ${row.ready} 份。` : `等你收取 ${row.ready} 份${row.prime ? `，含优选 ${row.prime} 份` : ''}。`;
  if (row.action === 'pet') return row.active ? '今天梳毛，下一轮正常饲料可产出优选。' : '先梳毛再喂正常饲料，这一轮就有优选。';
  if (row.action === 'supply') return '小麦可制饲料。应急草料免费，耗时加倍。';
  if (row.pending) return '已经记住照料，下一份正常饲料会产出优选。';
  if (row.cyclePrime) return '本轮产出优选，等它慢慢准备。';
  if (row.cycleGrass) return '正在吃应急草料，本轮耗时加倍。';
  return row.active ? '生产中，到时间再来收取。' : '添一份饲料，就能开始生产。';
}

function chooseRecipe(ctx) {
  const { rules, orders, usable } = ctx;
  const requests = orders().filter(order => !order.done);
  const meals = [];
  for (const recipe of rules.RECIPES) {
    if (!rules.recipeUnlock(S, recipe.id).ok || !recipe.cost.some(([id]) => rules.PANTRY[id] && usable(id) > 0)) continue;
    const missing = recipe.cost.filter(([id, n]) => usable(id) < n);
    const order = requests.find(item => item.recipe === recipe.id);
    meals.push({ recipe, missing, bonus: order?.bonus || 0, learned: !!S.homestead.history[recipe.id] });
  }
  return meals.sort((a, b) => a.missing.length - b.missing.length || b.bonus - a.bonus || Number(a.learned) - Number(b.learned))[0];
}

export function createHomesteadCare(ctx) {
  const { h, rules, fmt, button, title, small, itemName, goView, goBuild, goFarm, useIngredients, selectRecipe, available, act, notify, render } = ctx;
  const wheatLabel = () => `1小麦换${ranchLife(S).way === 'self_sufficient' ? 3 : 2}饲料`;
  const makeFeed = () => useIngredients({ type: 'makeFeed', count: 1 });
  const start = row => {
    if (row.action === 'house') { goBuild(row.home.id, 'home'); return; }
    if (row.action === 'supply') return available('wheat') ? makeFeed() : goFarm({ cropId: 'wheat' });
    ctx.openAnimalActivity(row.id, row.action);
  };
  function showProducer(item, animalId) {
    ctx.ranchContext = animalId ? { animalId } : {};
    goView('ranch');
    if (animalId) return;
    const product = item === 'cheese' || item === 'yogurt' ? 'milk' : item;
    const source = rules.ANIMALS.find(def => def.product === product);
    const row = source && ctx.body?.querySelector(`[data-adopt-kind="${source.id}"]`);
    if (!row) return;
    row.closest('details').open = true;
    row.scrollIntoView({ block: 'center' });
    row.querySelector('button:enabled')?.focus({ preventScroll: true });
  }
  function adoptionOptions(housing) {
    const hs = ctx.state(), made = Object.values(hs.history).filter(n => n > 0).length;
    const animals = hs.animals, full = animals.length >= 16;
    const options = rules.ANIMALS.map(def => {
      const home = Object.values(rules.HOUSING).find(v => v.kinds.includes(def.id));
      const steps = [
        full && ['已达到16只伙伴上限，增添住处不会增加总上限。', '管理已有伙伴', () => ctx.openAnimalActions(animals[0].id)],
        !housing.availableByKind[def.id] && [`需要有空位的${home.name}`, '去安排住处', () => goBuild(home.id, 'home')],
        def.id === 'cow' && made < 2 && [`完成两种料理（${made}/2）`, '去做不同料理', () => goView('kitchen')],
        def.id === 'sheep' && !hs.teaCount && ['完成一次招待（0/1）', '去招待朋友', () => goView('tea')],
        S.coins < def.price && [`还差${def.price - S.coins}噗灵`, '看看能卖的食材', () => goView('pantry')],
      ].filter(Boolean);
      const reason = full ? steps[0][0] : steps.map(step => step[0]).join('，');
      return h('div', { class: 'hs-adopt-option bento-row-card', 'data-adopt-kind': def.id },
        button(`${def.name} · ${fmt(def.price)} 噗灵`, () => act({ type: 'adopt', kind: def.id }), '', { disabled: !!reason }),
        h('img', { alt: '', 'data-adopt-preview': def.id, width: 68, height: 68 }),
        small(`每轮产出${itemName(def.product)} · ${Math.round(def.cycleMs / 60000)} 分钟`),
        def.desc && small(def.desc), small(reason || `${home.name}有空位，可以入住。`),
        reason && button(steps[0][1], steps[0][2], 'subtle'));
    });
    const disclosure = h('details', { class: 'hs-disclosure bento-row-card' }, h('summary', {}, '领养新伙伴'),
      small('只有后院的住处能安置伙伴，海风工坊里的住处仅作装饰。'), h('div', { class: 'hs-adopt-list' }, options));
    // 折叠时不额外渲染 3D 肖像，展开后复用伙伴卡图标缓存。
    disclosure.addEventListener('toggle', () => {
      if (!disclosure.open || !disclosure.isConnected) return;
      for (const img of disclosure.querySelectorAll('img[data-adopt-preview]:not([src])')) img.src = ctx.animalIcon(img.dataset.adoptPreview);
    });
    return disclosure;
  }
  function roundButton(plan) {
    if (!plan.ration.length) return null;
    const ids = plan.rows.map(row => row.id);
    return button(`先喂一轮 · ${plan.ration.length}份`, () => {
      const live = animalCarePlan(S, S.homestead.animals.filter(a => ids.includes(a.id)));
      if (live.ration.join(',') !== plan.ration.join(',')) { notify('伙伴的料槽变了，已为你重新排好。'); render(); return; }
      act({ type: 'feed', animalIds: live.ration, count: live.ration.length });
    }, '', { 'data-ranch-round': '' });
  }
  function supplies(plan) {
    const wheat = available('wheat'), held = Math.min(wheat, plan.reserve?.need('wheat') || 0);
    const rationNames = plan.ration.slice(0, 3).map(id => plan.rows.find(row => row.id === id).name).join('、');
    const next = !plan.rows.some(row => row.housed) ? '先摆好住处，梳毛后再喂正常饲料能得到优选。' :
      rationNames ? `先喂一轮给${rationNames}${plan.ration.length > 3 ? '等伙伴' : ''}各一份，缺料先顾备餐。` :
      plan.hungry.length ? `还没有饲料，${wheat ? '可用小麦兑换' : '先种一茬小麦'}，或添免费草料。` : '现在没有空腹停产的伙伴，补满会把多出的饲料留在槽里。';
    return h('div', { class: 'hs-feed-store', 'data-ranch-plan': '' },
      title('照料小铺', next),
      h('div', { class: 'hs-bento-pills' }, h('span', { class: 'hs-badge hs-badge--gold' }, `饲料 ${plan.food}`),
        h('span', { class: 'hs-badge' }, `小麦 ${wheat}${held ? ` · 备餐留 ${held}` : ''}`)),
      h('div', { class: 'hs-actions' },
        button(wheatLabel(), makeFeed, '', { disabled: wheat < 1, 'data-ranch-make-feed': '' }),
        button('去种小麦', () => goFarm({ cropId: 'wheat' }), 'subtle', { 'data-ranch-wheat': '' }),
        button('4饲料 · 104噗灵', () => act({ type: 'buyFeed', count: 4 }), '', { disabled: S.coins < 104 })),
      small('草料免费，耗时加倍，产物为普通。补满普通饲料可替换待用草料，不影响本轮。'));
  }
  function kitchenCard(plan) {
    const meal = !plan.reserve && chooseRecipe(ctx);
    if (!meal && !plan.reserve) return h('div', { class: 'hs-journal-block', 'data-ranch-processing': '' },
      h('h4', {}, '从牧场到餐桌'), small('收进冰箱的蛋、奶都可以直接用来做菜。两份鲜奶还能做一份奶酪。'),
      button('看看食材柜', () => goView('pantry'), 'subtle'));
    const { recipe, missing, bonus } = meal || {};
    const line = !meal ? '备餐清单会跟着收获更新。' : missing.length
      ? `还缺${missing.map(([id, n]) => itemName(id) + ' ×' + (n - ctx.usable(id))).join('、')}。`
      : `现在就能做，成品回收 ${ctx.rules.dishPrice(recipe.id)} 起。`;
    const id = recipe?.id || plan.reserve.recipe;
    const go = () => { if (plan.reserve) goView('prep'); else { selectRecipe(id); goView('kitchen'); } };
    return h('article', { class: 'hs-journal-block hs-meal-pick', 'data-ranch-processing': '' },
      h('img', { src: ctx.dishIcon(id, 'normal', plan.reserve?.variant || 'plain'), alt: '', loading: 'lazy' }),
      h('h4', {}, plan.reserve?.name || recipe.name), small(line), bonus > 0 && small(`今日来客请求 · 交付另加 ${bonus} 噗灵，每天限选一道。`),
      button(plan.reserve ? '继续备餐' : '去看这道菜', go, 'primary', { 'data-ranch-recipe': id }));
  }
  function renderRanchJournal(plan) {
    const found = getLifeDiscoveries(S).found || {}, friend = plan.rows.find(row => row.housed);
    const schedule = plan.schedule.filter(row => row.action !== 'wait').slice(0, 6);
    const supply = available('wheat') ? wheatLabel() : '去看小麦';
    const next = plan.closest;
    const at = next && new Date(next.end).toTimeString().slice(0, 5);
    const tasks = schedule.map(row => h('div', { class: 'hs-journal-row', 'data-animal-journal': row.id },
      h('div', {}, h('strong', {}, `${row.name} · ${itemName(row.product)}`), small(careHint(row))),
      button(row.action === 'supply' ? supply : TASK_LABEL[row.action], () => start(row), 'subtle', { 'data-ranch-task': row.action })));
    return h('section', { class: 'hs-ranch-journal', 'data-ranch-journal': '' },
      title('伙伴生活手账'),
      h('div', { class: 'hs-journal-grid' },
        h('article', { class: 'hs-journal-block', 'data-ranch-schedule': '' },
          h('h4', {}, '今天的牧场日程'),
          next && small(`${at} · ${next.name}的${itemName(next.product)}预计可取`),
          tasks.length ? tasks : small('已经照料好了，等下一份产物吧。')),
        kitchenCard(plan), ctx.ranchLife.wayCard(), ctx.ranchLife.bondCard(plan),
        h('article', { class: 'hs-journal-block', 'data-ranch-walk-preview': '' }, h('h4', {}, '去院里散散步'),
          friend ? small(`${friend.name} · ${walkSpeciesMove(friend.kind).line}`) : small('先给伙伴安排住处，就能一起出门了。'),
          h('p', { class: 'hs-muted', 'data-ranch-company': '' }, found.animal_garden_walk ? '已记下和伙伴一起逛花园的时光。' :
            found.animal_stroll ? '已记下一起散步的时光。下次试着在两种摆件旁停一停。' : '一起走一段，在住处旁停一会儿，留下第一份散步回忆。'),
          friend && button(`看看${friend.name}`, () => ctx.openAnimalActions(friend.id), 'subtle'))));
  }
  return { renderRanchJournal, roundButton, supplies, showProducer, adoptionOptions };
}
