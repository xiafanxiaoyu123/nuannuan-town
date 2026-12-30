// 家园牧场手账、冰箱、餐桌、茶会招待与料理图鉴子视图（由 homestead-panels.js 门面装配调用）
import { panelArt } from '../ui/components/panel-art.js';
import { S } from '../core/state.js';
import { dishRecipient } from '../ui/chat/dishes.js';
import { icon } from '../core/icon-renderer.js';
import { npcIco } from '../core/icons.js';
import { FRUIT, NPCS } from '../data.js';
import { getMealPrep } from '../shared/meal-prep.js';
import { dishList, dishName, moveNotice, retrieveHint, returnedDish, tableName, teaReward } from '../shared/dining-summary.js';
import { mealReserve } from '../shared/animal-care-plan.js';
import { Momo } from '../models/character.js';
import { createHomesteadCare } from './homestead-care-plan.js';
import { createRanchLife } from './homestead-ranch-life.js';
import { mountTeaPlay } from './homestead-tea-play.js';
import { mountMealPrep } from './meal-prep-panel.js';
import { createCafeMemoryCard } from './cafe-specials-panel.js';

const TAG_NAMES = { sweet: '甜点', fresh: '清新', warm: '暖心热食', milky: '奶香', drink: '茶饮' };
const FRIENDS = [{ id: 'momo', name: '大喵' }, ...NPCS];
const INTRO = ['在后院摆好库存里的奶油鸡舍。', '先给小鸡梳毛，再喂饲料产出优选鸡蛋。', '用随礼的鸡蛋，做一碗热乎乎的蒸蛋羹。'];

export function createHomesteadViews(ctx) {
  const life = createRanchLife(ctx);
  const care = createHomesteadCare(Object.assign(ctx, { ranchLife: life }));
  const {
    game, ui, rules, h, fmt, button, small, title, itemName, safeDish, dishIcon, animalIcon,
    QUALITY, state, notify, available, usable, orders, goBuild, goFarm, goView, act, secondary,
    render, show, openAnimalActivity, selectRecipe,
  } = ctx;
  const portrait = id => h('img', { src: id === 'momo' ? icon('homestead:momo', () => new Momo().root, { pitch: .12, yaw: .2, size: 128 }) : npcIco(id), alt: '', loading: 'lazy' });

  function renderWelcome() {
    ctx.body.append(h('div', { class: 'hs-welcome hs-scroll' },
      h('div', { class: 'hs-welcome-art' }, h('img', { src: animalIcon('chicken'), alt: '奶油小鸡' }), h('img', { src: dishIcon('egg_custard'), alt: '田园蒸蛋羹' })),
      h('section', {}, h('span', { class: 'hs-eyebrow' }, '家园初遇'),
        h('h3', {}, '从一枚鸡蛋开始'),
        h('ol', {}, INTRO.map(text => h('li', {}, text))),
        button('领取小鸡与奶油鸡舍', () => act({ type: 'tutorial' }), 'primary'),
        small('免费领养，另送 4 份饲料与 1 枚鸡蛋。缺料只会暂停生产，伙伴会留下来。'))));
  }

  function renderPrep() {
    const plan = getMealPrep(S), source = S, generation = ctx.stateGeneration;
    if (!plan) { ctx.body.append(h('div', { class: 'hs-empty' }, panelArt('empty-plate'), title('挑一道今天想做的菜'), small('在菜谱里点「追踪这一份备餐」，把食材去向留在清单中。'), button('去看看菜谱', () => goView('kitchen'), 'primary'))); return; }
    const current = () => !ctx.destroyed && ctx.panel && ctx.view === 'prep' && S === source && generation === ctx.stateGeneration;
    const openRecipe = () => { const live = getMealPrep(S); if (!live) return; selectRecipe(live.recipeId, live.variant); goView('kitchen'); };
    const route = row => {
      if (!current()) return;
      if (row.action === 'farm') goFarm({ cropId: row.cropId, fruit: !!FRUIT[row.cropId] });
      else if (row.action === 'collect' || row.action === 'feed') openAnimalActivity(row.animalId, row.action);
      else if (row.action === 'process') ctx.useIngredients({ type: 'process', item: row.processItem, count: 1 });
      else if (row.action === 'build') goBuild(row.furnitureId, row.zone);
      else if (row.action === 'kitchen') openRecipe();
      else care.showProducer(row.id, row.animalId);
    };
    const board = mountMealPrep(ctx.body, { getPlan: () => getMealPrep(S), getTarget: ctx.farmTarget, current,
      onRecipe: openRecipe, onRoute: route, onClear: () => { if (current() && act({ type: 'clearRecipePlan' }, { redraw: false }).ok) goView('kitchen'); },
      onPlanChanged: () => { if (current()) render(); }, dishIcon });
    ctx.viewCleanup = () => board.dispose();
  }


  function showRehome(id, animalModal) {
    const preview = rules.getRehomePreview(S, id);
    if (!preview.ok) { notify(preview.reason, true); return; }
    const prevFocus = document.activeElement;
    const content = h('div', { class: 'hs-rehome' }), input = h('input', { class: 'hs-search', placeholder: '输入伙伴的完整名字', 'aria-label': '确认送养伙伴的名字', autocomplete: 'off' });
    const modal = secondary(content, {
      onClose: () => {
        queueMicrotask(() => { if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true }); });
      },
    });
    const confirm = button('确认永久送养', () => {
      const result = act({ type: 'rehome', animalId: id, confirmName: input.value }, { redraw: false });
      if (result.ok) { modal.close(true); animalModal.close(true); ctx.ranchContext = {}; if (ctx.panel) render(); }
    }, 'danger', { disabled: true });
    input.oninput = () => { confirm.disabled = input.value !== preview.name; };
    input.onkeydown = e => { if (e.key === 'Enter' && !confirm.disabled) { e.preventDefault(); confirm.click(); } else if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; confirm.disabled = true; } };
    const returns = [preview.feed && `${preview.feed}份普通饲料`, ...Object.entries(preview.products || {}).filter(([, n]) => n).map(([item, n]) => `${n}份${itemName(item)}`)].filter(Boolean);
    content.append(h('h3', {}, `送养${preview.name}？`), h('p', { class: 'hs-notice bento-stat-bar' }, '伙伴离开后无法找回。领养费用不退还；免费草料不保留。'), small(returns.length ? `会退回：${returns.join('、')}。` : '目前没有可退回的饲料或产物。'), small(`输入「${preview.name}」确认这次决定。`), input, h('div', { class: 'hs-actions' }, button('让它继续留在家里', () => modal.close(true), 'primary'), confirm));
  }

  function dishCard(key, number, onClick, extra = '') {
    const dish = safeDish(key), recipe = rules.RECIPE[dish.recipe];
    if (!recipe) return null;
    const card = button('', onClick, `hs-dish-card ${extra}`, { 'data-dish-key': key });
    card.append(h('img', { src: dishIcon(dish.recipe, dish.quality, dish.variant), alt: '', loading: 'lazy' }), h('strong', {}, recipe.name), h('small', {}, `${QUALITY[dish.quality] || '家常'}${dish.variant === 'milky' ? ' · 奶香' : ''} · ${number}份`)); return card;
  }

  function milkStation(reserve) {
    const bench = life.workshop(reserve), cow = state().animals.find(animal => rules.ANIMAL[animal.kind].product === 'milk');
    if (usable('milk') < 2) bench.append(button(cow ? '去照料奶牛' : '奶牛入住条件', () => care.showProducer('milk', cow?.id), 'subtle'));
    return bench;
  }

  function pantryShelf(reserve) {
    const stocked = [], missing = [];
    for (const [id, def] of Object.entries(rules.PANTRY)) {
      if (id === 'feed') continue;
      const n = available(id);
      const protectedStock = n > 0 && reserve?.need(id) > 0 && reserve.spare(id) === 0;
      const card = h('article', { class: `hs-pantry-item bento-row-card${n ? ' has-stock' : ''}`, 'data-pantry-item': id, title: def.story || def.desc || '' },
        h('strong', {}, def.name), h('span', { class: 'hs-badge' }, `${n} 份`),
        def.desc && small(def.desc), protectedStock && small(`留给${reserve.name}`),
        n > 0 && button(`卖1份 · ${def.sell}噗灵`, () => ctx.useIngredients({ type: 'sellIngredient', item: id, count: 1 }), 'subtle'));
      if (n) stocked.push(card);
      else missing.push(card);
    }
    return h('section', {}, title('牧场食材', '普通和优选分开存放，制作时可改为优先使用优选。'),
      stocked.length ? h('div', { class: 'hs-pantry-items' }, stocked) : button('去牧场收取食材', () => { ctx.ranchContext = {}; goView('ranch'); }, 'subtle'),
      missing.length > 0 && h('details', { class: 'hs-disclosure' }, h('summary', {}, `查看缺货的 ${missing.length} 种食材`),
        h('div', { class: 'hs-pantry-items' }, missing)));
  }

  function renderPantry() {
    const hs = state(), tables = surfaces(), grid = h('div', { class: 'hs-dish-grid' });
    const dishTotal = Object.values(hs.dishes).reduce((a, b) => a + b, 0);
    const pantryTotal = Object.keys(rules.PANTRY).filter(id => id !== 'feed').reduce((sum, id) => sum + available(id), 0);
    const fruitTotal = Object.keys(FRUIT).reduce((sum, id) => sum + available(id), 0);
    const statsBar = h('div', { class: 'hs-bento-hub-bar', 'data-pantry-bento-stats': '' },
      h('article', { class: 'hs-bento-stat-card bento-row-card' }, h('span', { class: 'hs-badge hs-badge--accent' }, '料理冷柜'), h('strong', {}, `${dishTotal} 份在库`), small(`家中已摆餐桌 ${hs.placed.length} 份`)),
      h('article', { class: 'hs-bento-stat-card bento-row-card' }, h('span', { class: 'hs-badge hs-badge--gold' }, '果园温室'), h('strong', {}, `鲜果 ${fruitTotal} 份`), small('果园与田园直通厨房备料')),
      h('article', { class: 'hs-bento-stat-card bento-row-card' }, h('span', { class: `hs-badge ${usable('milk') > 0 ? 'hs-badge--ready' : ''}` }, '鲜奶加工坊'), h('strong', {}, `牧场鲜货 ${pantryTotal} 份`), small(`鲜奶余量 ${usable('milk')} 份 · 可凝酪发酵`)));
    Object.entries(hs.dishes).filter(([, n]) => n > 0).forEach(([key, n]) => grid.append(dishCard(key, n, () => showDish(key))));
    if (!grid.children.length) grid.append(h('div', { class: 'hs-empty' }, panelArt('empty-fridge'), h('h3', {}, '冰箱在等第一份手作料理'), small('去厨房做一道蛋羹。做好的菜会真实入库，可以摆桌、取回、招待居民、分享给小镇好友或出售。'), button('去做一道菜', () => goView('kitchen'), 'primary')));
    const reserve = mealReserve(S);
    ctx.body.append(h('div', { class: 'hs-pantry hs-scroll' }, statsBar, title('成品料理', '点一道菜可摆桌、招待居民、出售或送给好友。已上桌的菜需先取回。'), grid,
      hs.placed.length > 0 && h('section', {}, title(`家中已摆放 · ${hs.placed.length} 份`),
        h('div', { class: 'hs-placed-list' }, hs.placed.map(item => placedRow(item, tables)))),
      milkStation(reserve), pantryShelf(reserve),
      small('田地和果园的收获保存在背包中，制作时会一起检查库存。')));
  }

  function surfaces() { return game.homesteadWorld?.getSurfaces?.() || game.homestead?.getSurfaces?.() || ctx.kitchenContext.surfaces || []; }
  const tableBusy = id => state().tea?.surface === id;
  const tableItems = id => state().placed.filter(p => p.surface === id);
  const tableFree = table => Math.max(0, (table.anchors?.length || 0) - tableItems(table.id).length);

  function dishSeat(item, tables) {
    const table = tables.find(t => t.id === item.surface);
    const seat = table?.anchors.find(a => a.id === item.anchor);
    return [tableName(table, tables), seat?.label].filter(Boolean).join(' · ');
  }

  function findInPantry(key) {
    const card = ctx.body?.querySelector(`.hs-pantry [data-dish-key="${key}"]`);
    if (!card?.isConnected) return;
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'center' });
  }

  function retrieveDish(instanceId, options = {}) {
    const result = act({ type: 'retrieve', instanceId }, { ...options, silent: true });
    if (!result.ok) {
      notify(result.message, true);
      return result;
    }
    notify(returnedDish(state(), result.key));
    if (options.redraw === false) return result;
    const pantry = ctx.body?.querySelector('[data-table-pantry]');
    if (!pantry) findInPantry(result.key);
    else {
      pantry.dataset.tablePantry = result.key;
      pantry.textContent = '在冰箱查看刚取回的菜';
      pantry.focus({ preventScroll: true });
      pantry.scrollIntoView({ block: 'center' });
    }
    return result;
  }

  function placedRow(item, tables, atTable = false) {
    const busy = tableBusy(item.surface), name = dishName(item.key), seat = dishSeat(item, tables);
    const details = busy ? '招待中，结束后可整理' : retrieveHint(state(), item.key);
    return h('div', { class: 'hs-placed-row bento-row-card', 'data-placed-dish': item.id },
      h('span', {}, name, h('br'), h('small', {}, seat), h('br'), h('small', {}, details)),
      button('转个方向', () => act({ type: 'rotate', instanceId: item.id }), '', { disabled: busy }),
      button('取回冰箱', () => retrieveDish(item.id), '', {
        disabled: busy, 'data-placed-retrieve': item.id, 'aria-label': `取回冰箱，${seat}，${name}`,
      }),
      atTable && button('在桌边尝一口', () => act({ type: 'eatPlaced', instanceId: item.id }), '', { disabled: busy }));
  }

  function placeDish(key, table, options = {}) {
    if (!table) { notify('这张桌暂时不在家中，先摆好餐桌吧', true); return { ok: false }; }
    if (tableBusy(table.id)) { notify('朋友正在用这张桌，结束或取消招待后再整理吧', true); return { ok: false }; }
    const anchor = (table.anchors || []).map(a => typeof a === 'object' ? a.id : a).find(a => !state().placed.some(p => p.surface === table.id && p.anchor === a));
    if (anchor === undefined) { notify('这张桌已经摆满了，取回一道菜再摆放吧', true); return { ok: false }; }
    return act({ type: 'place', key, zone: table.zone, surface: table.id, anchor, rotation: 0 }, options);
  }

  function renderTable() {
    const tables = surfaces(), table = tables.find(t => t.id === ctx.tableContext.surface);
    if (!table) { ctx.body.append(h('div', { class: 'hs-empty' }, panelArt('empty-table'), h('h3', {}, '先摆好一张餐桌'), small('这张桌已经移动或收起，料理会按规则回到冰箱。'), button('查看冰箱', () => goView('pantry')), button('去装修摆桌', goBuild, 'primary'))); return; }
    const busy = tableBusy(table.id), entries = tableItems(table.id), free = tableFree(table), dishes = Object.entries(state().dishes).filter(([, n]) => n > 0);
    const manage = h('div', { class: 'hs-table-manager hs-scroll' }, title(tableName(table, tables), busy ? '这张桌正在招待朋友，结束后可以继续整理。' : `已经摆好 ${entries.length} 份 · 还能放 ${free} 份`));
    const actions = h('div', { class: 'hs-actions' }, button('查看冰箱', event => {
      const key = event.currentTarget.dataset.tablePantry;
      goView('pantry');
      if (key) findInPantry(key);
    }, '', { 'data-table-pantry': '' }));
    if (table.canHost) actions.append(button(busy ? '继续这场招待' : '用这张桌招待朋友', () => { ctx.kitchenContext = { surface: table.id, zone: table.zone }; goView('tea'); }, 'primary'));
    else actions.append(small('这张桌可以摆菜；邀请朋友需要餐桌或牧场野餐桌。'));
    const notice = moveNotice(state(), table.id);
    if (notice) manage.append(h('p', { class: 'hs-notice', 'data-table-move': table.id }, notice));
    manage.append(actions, title('桌上的料理'));
    const placed = h('div', { class: 'hs-placed-list' });
    for (const entry of entries) placed.append(placedRow(entry, tables, true));
    if (!entries.length) placed.append(small(busy ? '朋友的料理暂放在这张桌上。' : '桌面空着，选一份料理端上来吧。'));
    manage.append(placed, title('从冰箱端一道菜', busy ? '招待期间暂停摆放、旋转、取回和品尝。' : free ? '点击料理即可摆到这张桌的空位。' : '桌面已满，先取回或品尝一道菜。'));
    const grid = h('div', { class: 'hs-dish-grid' });
    for (const [key, n] of dishes) { const card = dishCard(key, n, () => placeDish(key, table)); card.disabled = busy || !free; grid.append(card); }
    if (!dishes.length) grid.append(h('div', { class: 'hs-empty' }, panelArt('empty-fridge'), small('冰箱里还没有可用料理。'), button('去厨房做一道', () => { ctx.kitchenContext = { surface: table.id, zone: table.zone }; goView('kitchen'); }, 'primary')));
    manage.append(grid); ctx.body.append(manage);
  }

  function showDish(key) {
    const dish = safeDish(key), recipe = rules.RECIPE[dish.recipe], hs = state();
    if (!recipe || !(hs.dishes[key] > 0)) { notify('这份料理已经被使用了', true); render(); return; }
    const tables = surfaces(), initial = ctx.kitchenContext.surface || tables[0]?.id || '';
    const select = h('select', { 'aria-label': '选择摆放餐桌' }, tables.map(table => h('option', { value: table.id, selected: table.id === initial }, `${tableName(table, tables)} · ${tableBusy(table.id) ? '招待中' : `余${tableFree(table)}位`}`)));
    const guest = h('select', { 'aria-label': '选择赠送居民' }, knownFriends().map(n => h('option', { value: n.id }, n.name)));
    const recipient = dishRecipient(ui, { class: 'hs-share-friend-select', 'data-hs-share-friend-select': '' });
    const content = h('div', { class: 'hs-dish-actions hs-scroll' }, h('img', { src: dishIcon(dish.recipe, dish.quality, dish.variant), alt: recipe.name }), h('h3', {}, recipe.name), small(`${QUALITY[dish.quality]}${dish.variant === 'milky' ? ' · 奶香' : ''} · 冰箱里有 ${hs.dishes[key]} 份`),
      small('摆桌可完整取回，品尝、赠居民和出售会消耗 1 份。送好友须由云存档核对，私聊可以分享做法。'));
    const modal = secondary(content, {
      onClose: () => {
        queueMicrotask(() => {
          if (!ctx.body?.isConnected || ctx.body.contains?.(document.activeElement)) return;
          (ctx.body.querySelector?.(`[data-dish-key="${key}"]`) || ctx.body.querySelector?.('.hs-dish-grid button:not(:disabled), .hs-nav button.selected'))?.focus({ preventScroll: true });
        });
      },
    });
    let consumed = false;
    const consume = action => { if (consumed || !modal.isCurrent()) return; const result = act(action, { redraw: false }); if (result.ok) { consumed = true; modal.close(true); if (ctx.panel) render(); } };
    const place = button('摆上餐桌', () => {
      if (consumed || !modal.isCurrent()) return;
      const result = placeDish(key, tables.find(t => t.id === select.value), { redraw: false });
      if (result.ok) { consumed = true; modal.close(true); if (ctx.panel) render(); }
    }, 'primary');
    const shareFriendBtn = button('送给好友', () => {
      void recipient.share(key, () => !consumed && modal.isCurrent(), () => {
        consumed = true;
        modal.close(true);
        if (ctx.panel) render();
      });
    }, 'primary hs-share-friend-btn', { 'data-hs-share-friend': key });
    const openChatShareBtn = button('好友私聊', () => {
      if (consumed || !modal.isCurrent()) return;
      modal.close(true);
      ctx.panel?.close?.(true);
      ui.friendsPanel?.({ tab: 'chat', friendId: recipient.selected()?.userId || '', shareDishKey: key });
    }, 'subtle hs-open-chat-btn', { 'data-hs-open-friends-share': key });
    const placementHint = small('');
    const updateTable = () => { const table = tables.find(t => t.id === select.value); place.disabled = !table || tableBusy(table.id) || tableFree(table) < 1; placementHint.textContent = !table ? '先摆放餐桌、茶几或厨房岛台，就能把菜端上桌。' : tableBusy(table.id) ? '这张桌正在招待朋友，结束后才能整理。' : !tableFree(table) ? '这张桌已经摆满，先取回或品尝一道菜。' : `还有${tableFree(table)}个空位，摆好后可完整取回。`; };
    select.onchange = updateTable; updateTable();
    content.append(h('div', { class: 'hs-dish-action-row bento-row-card' }, select, place), placementHint, ...(!tables.length ? [button('去装修摆桌', () => { modal.close(true); goBuild(); })] : []),
      h('div', { class: 'hs-dish-action-row bento-row-card' }, guest, button('送给居民', () => consume({ type: 'gift', key, resident: guest.value }))),
      h('div', { class: 'hs-dish-action-row hs-share-friend-row bento-row-card', 'data-hs-share-friend-row': '' }, recipient.picker, shareFriendBtn, openChatShareBtn),
      h('div', { class: 'hs-actions' }, button('自己尝一口', () => consume({ type: 'eat', key })), button(`出售 · ${fmt(rules.dishPrice(dish.recipe, dish.quality, dish.variant))} 噗灵`, () => consume({ type: 'sellDish', key, count: 1 })), button('查看这道菜谱', () => { modal.close(true); selectRecipe(dish.recipe, dish.variant); goView('kitchen'); }, 'subtle', { 'data-dish-open-recipe': dish.recipe })),
      ...orders().filter(o => o.recipe === dish.recipe).map(order => h('div', { class: 'hs-order-delivery bento-row-card' }, button(order.done ? '今天已经交付过了' : '交给今日来客', () => consume({ type: 'order', key, orderId: order.id }), 'primary', { disabled: order.done }), small(order.done ? '每天三选一，明天再来准备新的料理。' : '消耗1份料理，今日三个请求中只能完成一个。'))));
  }

  function knownFriends() { return FRIENDS.filter(n => n.id === 'momo' || (S.npc?.[n.id]?.t || 0) > 0); }

  function renderTea() {
    const hs = state(); if (hs.tea) { renderTeaSession(hs.tea); return; }
    const all = surfaces(), tables = all.filter(t => t.canHost), picked = [], guests = [ctx.kitchenContext.guest === 'man' && (S.npc?.man?.t || 0) > 0 ? 'man' : 'momo'], grid = h('div', { class: 'hs-dish-grid' }), selected = h('p', { class: 'hs-notice bento-stat-bar' }, '选择餐桌，再选料理和朋友。');
    const menuPreview = h('section', { class: 'hs-tea-menu-preview bento-row-card', 'data-tea-menu-preview': '', 'aria-live': 'polite' });
    const tableSelect = h('select', { 'aria-label': '选择招待餐桌' }, tables.map(t => h('option', { value: t.id, selected: t.id === ctx.kitchenContext.surface }, tableName(t, all))));
    const capacity = () => Math.min(3, tables.find(t => t.id === tableSelect.value)?.anchors.length || 0);
    const update = () => {
      start.disabled = !tables.length || !picked.length || !guests.length || picked.length > capacity();
      menuPreview.dataset.teaReady = String(!start.disabled);
      selected.textContent = !tables.length ? '先摆放一张可以招待的餐桌。' : !picked.length ? '选至少一道料理，就可以邀请朋友。' : !guests.length ? '再邀请一位朋友，就可以开席。' : picked.length > capacity() ? `这张桌最多摆 ${capacity()} 份，请取消多选的料理。` : `已选 ${picked.length} 份料理 · 已邀请 ${guests.length} 位朋友 · 这张桌最多摆 ${capacity()} 份`;
      const menu = rules.getTeaMenuPreview(picked, guests);
      if (!start.disabled) selected.textContent += `。开席预留 ${dishList(picked)}。完成消耗 ${picked.length} 份，取消全退。`;
      menuPreview.replaceChildren(h('strong', {}, '这一桌的小心思'), ...menu.guests.map(guest => {
        const name = FRIENDS.find(friend => friend.id === guest.id)?.name || '朋友', dish = menu.dishes.find(value => value.key === guest.key);
        const match = !dish ? `${name}喜欢${TAG_NAMES[guest.preference]}。`
          : guest.liked ? `${name}会喜欢「${dishName(dish.key)}」的${TAG_NAMES[guest.preference]}味道。`
          : `${name}会先尝「${dishName(dish.key)}」，更喜欢${TAG_NAMES[guest.preference]}。`;
        return h('p', { class: `hs-tea-match ${guest.liked ? 'is-liked' : ''}`, 'data-tea-match': guest.id },
          match, h('strong', { 'data-tea-preview-reward': guest.id }, teaReward(state(), guest)));
      }), ...(!menu.guests.length ? [small('选一位朋友，就能看看今天的搭配。')] : []), menu.theme ? h('div', { class: 'hs-tea-theme bento-row-card', 'data-tea-theme': menu.theme.id }, h('strong', {}, `小彩蛋 · ${menu.theme.title}`), small('这份搭配藏着一段小故事，开席再听。')) : small(picked.length ? '不同料理也会碰出桌边小故事，试试甜点配饮品。' : '先选料理，再看看会聊起什么。'));
    };
    const start = button('开始招待', () => {
      const result = act({ type: 'teaStart', keys: picked.slice(), guests: guests.slice(), surface: tableSelect.value }, { silent: true });
      if (!result.ok) return notify(result.message, true);
      // 选菜与递菜共用同一页，开席后不要沿用底部“开始”按钮的滚动位置和焦点。
      const scene = ctx.body.querySelector('[data-tea-play]');
      if (!scene) return;
      scene.scrollTop = 0;
      scene.querySelector('[data-tea-dish]')?.focus({ preventScroll: true });
    }, 'primary', { disabled: true, 'data-tea-start': '' });
    selected.dataset.teaReserve = '';
    tableSelect.onchange = update;
    Object.entries(hs.dishes).filter(([, number]) => number > 0).forEach(([key, number]) => {
      const card = dishCard(key, number, () => { const i = picked.indexOf(key); if (i >= 0) picked.splice(i, 1); else if (picked.length < capacity()) picked.push(key); else { notify(tables.length ? '这张桌的料理已经选满了' : '请先在家中摆放餐桌或牧场野餐桌'); return; } const on = picked.includes(key); card.classList.toggle('selected', on); card.setAttribute('aria-pressed', String(on)); update(); }); card.setAttribute('aria-pressed', 'false'); card.append(h('small', { class: 'hs-tea-dish-tags' }, rules.getTeaMenuPreview([key]).dishes[0].tags.map(tag => TAG_NAMES[tag]).join(' · '))); grid.append(card);
    });
    if (!grid.children.length) grid.append(h('div', { class: 'hs-empty' }, panelArt('empty-plate'), small('冰箱里还没有料理，先做一份，再请朋友来尝尝。'), button('去厨房', () => goView('kitchen'))));
    const guestList = h('div', { class: 'hs-guest-list' }, knownFriends().map(n => {
      const card = button('', () => { const i = guests.indexOf(n.id); if (i >= 0) guests.splice(i, 1); else if (guests.length < 2) guests.push(n.id); else { notify('这次最多邀请两位朋友'); return; } const on = guests.includes(n.id); card.classList.toggle('selected', on); card.setAttribute('aria-pressed', String(on)); update(); }, `hs-guest bento-row-card ${guests.includes(n.id) ? 'selected' : ''}`, { 'aria-pressed': String(guests.includes(n.id)) }); card.append(portrait(n.id), h('span', { class: 'hs-guest-copy' }, h('strong', {}, n.name), h('small', {}, `喜欢${TAG_NAMES[rules.getTeaMenuPreview([], [n.id]).guests[0].preference]}`))); return card;
    }));
    ctx.body.append(h('div', { class: 'hs-tea-select hs-scroll' }, title('选一张亲手摆好的餐桌'), tables.length ? tableSelect : h('div', { class: 'hs-notice bento-row-card' }, small('先在家园摆放牧场野餐桌，或在小屋摆好餐桌，再邀请朋友。'), button('去装修摆桌', () => { ctx.panel?.close(true); game.homesteadWorld?.buildRanch?.(); })), title('为朋友留个座位', '来客会到你选择的真实餐桌旁。'), guestList, title('今天准备吃什么'), grid, menuPreview, selected, h('div', { class: 'hs-actions' }, start), small('每位居民每天首次收到料理，合口味好感 +2，其他料理 +1。送礼与招待共用次数。搬动或收回餐桌会取消招待并退回料理。'))); update();
  }

  function renderTeaSession(task) {
    const source = S, generation = ctx.stateGeneration;
    const current = () => !ctx.destroyed && source === S && generation === ctx.stateGeneration && !!ctx.panel && state().tea?.id === task.id;
    const play = mountTeaPlay(ctx.body, {
      taskId: task.id, getTask: () => state().tea, getState: () => S, isCurrent: current, dishIcon, portrait,
      onServe: (guest, key) => current() ? act({ type: 'teaServe', taskId: task.id, guest, key }, { silent: true, redraw: false }) : { ok: false, message: '这场招待已结束。' },
      onFinish: skip => current() && act({ type: 'teaFinish', taskId: task.id, ...(skip ? { skip: true } : {}) }),
      onVisit: () => { if (current()) { ctx.panel?.close(true); game.homesteadWorld?.visitTea?.(); } },
      onCancel: async () => {
        const yes = await ui.confirm('把料理收好？', `取消后退回冰箱 ${task.keys.length} 份 · ${dishList(task.keys)}。本场不增加好感。`, '取消并退回');
        if (yes && current()) act({ type: 'teaCancel', taskId: task.id });
      },
    });
    ctx.viewCleanup = () => play.dispose();
  }

  function renderBook() {
    const hs = state(), todayOrders = orders(), made = rules.RECIPES.filter(r => (hs.history[r.id] || 0) > 0 || (hs.book[r.id]?.count || 0) > 0).length;
    const requestCards = h('div', { class: 'hs-order-grid' }, todayOrders.map(order => {
      const recipe = rules.RECIPE[order.recipe], entry = Object.entries(hs.dishes).find(([key, n]) => n > 0 && safeDish(key).recipe === order.recipe);
      return h('article', { class: 'hs-order-card bento-row-card', 'data-order-id': order.id }, h('strong', {}, recipe.name), small(order.done ? '今日已交付，明天刷新' : entry ? `冰箱有${entry[1]}份 · ${QUALITY[safeDish(entry[0]).quality]}` : '冰箱还没有这道料理'), small(`料理价值另加 ${fmt(order.bonus)} 噗灵`),
        button(order.done ? '今天已完成' : entry ? '交付这道料理 · 1份' : '去准备这道菜', () => {
          if (entry) act({ type: 'order', orderId: order.id, key: entry[0] });
          else { selectRecipe(recipe.id); goView('kitchen'); }
        }, entry && !order.done ? 'primary' : '', { disabled: order.done }));
    }));
    ctx.body.append(h('div', { class: 'hs-book hs-scroll' }, title(`我的料理图鉴 · ${made} / ${rules.RECIPES.length}`, '制作记录会一直留下；记录不是可以再次领取的成品。'),
      h('div', { class: 'hs-actions hs-life-discoveries-entry' }, button('生活发现', () => { const savedBack = ctx.panelBack; ctx.panel?.close(true); game.ui.withBack(() => { ctx.panelBack = savedBack; show('book'); }, '料理手账', () => game.ui.lifeDiscoveries?.()); }, 'subtle', { 'data-life-discoveries-entry': '' })),
      createCafeMemoryCard({
        onCook: recipeId => { selectRecipe(rules.RECIPE[recipeId] ? recipeId : 'milk_pudding'); goView('kitchen'); },
        onVisitCafe: () => { const savedBack = ctx.panelBack; ctx.panel?.close(true); game.ui.withBack(() => { ctx.panelBack = savedBack; show('book'); }, '料理手账', () => game.openShop('cafe')); },
        onHost: () => { ctx.kitchenContext = { guest: 'man' }; goView('tea'); },
      }),
      title('今日来客 · 三选一', '挑一道料理交付，每天只能完成一个请求。北京时间00:00刷新。'), requestCards,
      h('div', { class: 'hs-book-grid' }, rules.RECIPES.map(recipe => {
        const record = hs.book[recipe.id], times = hs.history[recipe.id] || record?.count || 0;
        return h('article', { class: `hs-book-card bento-row-card ${times ? '' : 'undiscovered'}`.trim() }, h('img', { src: dishIcon(recipe.id), alt: recipe.name, loading: 'lazy' }), h('div', {}, h('strong', {}, recipe.name), small(times ? `做过 ${times} 次 · 最好 ${QUALITY[record?.best] || '家常'}` : '还没有亲手完成'), small((recipe.tags || []).map(tag => TAG_NAMES[tag] || tag).join(' · ')), times && recipe.story ? h('p', { class: 'hs-lore-story' }, recipe.story) : small(recipe.desc), button(times ? '再做一次' : '看看材料', () => { selectRecipe(recipe.id); goView('kitchen'); }, 'subtle')));
      })), title('生活小贴士'), h('ul', { class: 'hs-tips bento-row-card' }, h('li', {}, '家园摆好适合的住处才会生产；收起住处后暂停，重新摆放会继续。睡觉不会加速。'), h('li', {}, '领养奶牛：做过两种不同料理。领养绵羊：完成一次真实招待。'), h('li', {}, '每道菜首做后可快捷制作，做满3次可批量制作1至5份。'), h('li', {}, '摆在桌上的料理仍属于你；先取回冰箱才能出售或赠送。'), h('li', {}, '招待与照料的每日奖励按北京时间00:00刷新。'))));
  }

  function openDishActions(instanceId) {
    const instance = state().placed.find(item => item.id === instanceId);
    if (!instance) { show('pantry'); return; }
    const dish = safeDish(instance.key), recipe = rules.RECIPE[dish.recipe], busy = tableBusy(instance.surface);
    const content = h('div', { class: 'hs-dish-actions' },
      h('img', { src: dishIcon(recipe.id, dish.quality, dish.variant), alt: recipe.name }),
      h('h3', {}, dishName(instance.key)), small(dishSeat(instance, surfaces())),
      small(busy ? '朋友正在使用这张桌，结束或取消招待后再整理吧。' : retrieveHint(state(), instance.key)));
    const actionBack = game.ui._pendingModalBack;
    if (actionBack) game.ui._pendingModalBack = null;
    const modal = secondary(content, { onBack: actionBack?.onBack || actionBack?.fn, backLabel: actionBack?.backLabel || actionBack?.label });
    const consume = type => {
      const result = type === 'retrieve' ? retrieveDish(instanceId, { redraw: false }) : act({ type, instanceId }, { redraw: false });
      if (!result.ok) return;
      modal.close(true);
      if (ctx.panel) render();
    };
    content.append(h('div', { class: 'hs-actions' }, button('转个方向', () => act({ type: 'rotate', instanceId }, { redraw: false }), '', { disabled: busy }), button('取回冰箱', () => consume('retrieve'), 'primary', { disabled: busy }), button('在桌边尝一口', () => consume('eatPlaced'), '', { disabled: busy })), button(busy ? '查看这场招待' : '整理这张餐桌', () => { modal.close(true); const context = { surface: instance.surface, zone: instance.zone }; const openTarget = () => { if (busy) ctx.openTea(context); else ctx.openTable(context); }; if (!ctx.panel) game.ui.withBack(() => { if (actionBack) game.ui._pendingModalBack = actionBack; openDishActions(instanceId); }, recipe.name, openTarget); else openTarget(); }));
  }

  return { ranchLife: life, renderWelcome, renderPrep, ...care, showRehome, surfaces, renderPantry, renderTable, renderTea, renderBook, openDishActions };
}
