// 衣橱与搭配小屋：面板、网格、工具栏、造型工坊、作品卡与上班方案视图层
// 通过显式接收 (wardrobe, deps) 解耦渲染细节，保持零外部直接依赖与沙箱兼容。

function navButtonsHoriz(e, clickOnMove = false, sfx) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
  const btns = [...e.currentTarget.querySelectorAll('button:not([disabled])')];
  const idx = btns.indexOf(e.target?.closest?.('button'));
  if (idx < 0 || btns.length < 2) return;
  e.preventDefault();
  if (!clickOnMove && sfx) sfx('tab');
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
  const next = e.key === 'Home' ? btns[0] : e.key === 'End' ? btns.at(-1) : btns[(idx + step + btns.length) % btns.length];
  next?.focus({ preventScroll: true });
  next?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  if (clickOnMove) next?.click();
}

function navWorkGroupHoriz(e, audio) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const grp = e.target?.closest?.('.work-btns');
  if (!grp) return;
  const btns = [...grp.querySelectorAll('button:not([disabled])')];
  const idx = btns.indexOf(e.target?.closest?.('button'));
  if (idx < 0 || btns.length < 2) return;
  e.preventDefault();
  audio.sfx('tab');
  btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus({ preventScroll: true });
}

// Tab 只停一次，方向键负责图卡间移动。重绘后将焦点交回当前单品。
function restoreWardrobeGrid(w, top, focused) {
  const item = w.grid.querySelector('.item.sel') || w.grid.querySelector('.item');
  if (item) item.tabIndex = 0;
  w.grid.scrollTop = top;
  if (!focused) return;
  const target = item || w.filterBar?.querySelector('.on');
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function craftNote(it, { S, craftStatus, CRAFT_MAT }) {
  if (it?.only !== 'craft') return '';
  const { set } = craftStatus(S, it.set);
  if (!set) return '';
  const needs = Object.entries(set.mats).map(([id, n]) => `${CRAFT_MAT[id].name} ×${n}`);
  return `特殊制作 · ${set.coins} 噗灵 · ${needs.join('、')}`;
}

function buildAlbumNote(outfit, occasionId, CLOTH, STYLES, SETS, ALBUM_OCCASIONS) {
  const pieces = Object.values(outfit || {}).map((id) => CLOTH?.[id]).filter((c) => c && c.acc !== 'none' && c.back !== 'none');
  const styleCnt = {};
  const setCnt = {};
  for (const c of pieces) {
    if (c.style) styleCnt[c.style] = (styleCnt[c.style] || 0) + 1;
    if (c.set) setCnt[c.set] = (setCnt[c.set] || 0) + 1;
  }
  const topStyle = Object.entries(styleCnt).sort((a, b) => b[1] - a[1])[0];
  const activeSet = Object.entries(setCnt).find(([, n]) => n >= 3);
  const occName = ALBUM_OCCASIONS?.find((o) => o.id === occasionId)?.name || '日常';
  const resonance = activeSet && SETS?.[activeSet[0]] ? `「${SETS[activeSet[0]].name}」三件套共鸣` : topStyle && STYLES?.[topStyle[0]] ? `${STYLES[topStyle[0]].name}主调×${topStyle[1]}` : '清爽混搭';
  const lore = CLOTH?.[outfit?.dress]?.story || pieces.find((c) => c.story)?.story || '轻盈剪裁，记录此刻心动灵感。';
  return `灵感笔记（${occName} · ${resonance}）：${lore}`;
}

const STYLE_BAR_COLORS = {
  sweet: '#ff8fb1',
  fresh: '#6fcf9f',
  elegant: '#b39ddb',
  cool: '#5fa8ee',
  casual: '#f3b855',
};

function trackedDressPlan({ ui, S }, mode) {
  const task = ui?.tracked;
  if (S.settings.questOff || !task?.dressPlan) return null;
  if (task.key === 'guide') return mode === 'shop' ? task.dressPlan : null;
  return task.key === S.settings.track ? task.dressPlan : null;
}

function showSuggestedPiece(w, plan, deps) {
  if (!plan || !w.canEditOutfit()) return;
  const { item, have } = plan.next;
  w.finder.reset();
  w.styleFilter = plan.focus.styleFilter;
  w.cat = item.cat;
  w.sel = item.id;
  w.grid.scrollTop = 0;
  w.renderTabs();
  if (!have && !deps.S.owned.includes(item.id)) w.pick(item);
  else { w.renderGrid(); w.renderFoot(); }
  w.grid.querySelector('.item.sel')?.focus({ preventScroll: true });
}

export function openWardrobeView(w, mode, deps) {
  const { S, CLOTH, normalizeMomoCloak, outfitToLook, h, fmt, audio, setEffectChip, svg, coinIco, ui, bus, navigateButtonGrid } = deps;
  // 先选搭配路线的玩家带着初始资金进店时，直接看到能买得起的头饰。图鉴指定单品优先。
  const starter = mode === 'shop' && S.settings.track === 'guide:home' && !S.stats.bought_clothes;
  const focusTarget = w._focusTarget || trackedDressPlan(deps, mode)?.()?.focus || (starter ? { cat: 'acc' } : null);
  w._focusTarget = null;
  w.mode = mode; // 'closet' 只能换装；'shop' 可以购买
  w.momoSession = (w.momoSession || 0) + 1;
  w.saveIdentity = S;
  w.entry = { outfit: { ...S.outfit }, momo: normalizeMomoCloak(S.momoCloak) };
  w.trialSet = null;
  w.closing = false;
  w.stageZoomed = false;
  w.camera.position.set(0, 2.2, 10.2);
  w.camera.lookAt(0, 1.55, 0);
  w.momoSel = focusTarget?.momoSel ? normalizeMomoCloak(focusTarget.momoSel) : normalizeMomoCloak(S.momoCloak);
  w.subject = focusTarget?.subject === 'momo' ? 'momo' : 'nikki';
  w.momo.setCloak(w.subject === 'momo' ? w.momoSel : S.momoCloak);
  const momo = w.subject === 'momo';
  w.momo.root.visible = momo;
  w.momo.root.position.set(0, w.stageY, 0);
  w.momo.root.scale.setScalar(2.48);
  w.holder.visible = !momo;
  w.preview = { ...S.outfit };
  if (focusTarget?.cat) w.cat = focusTarget.cat;
  if (focusTarget?.sel && CLOTH?.[focusTarget.sel]) {
    const fc = CLOTH[focusTarget.sel];
    w.cat = fc.cat;
    w.sel = fc.id;
    if (fc.only === 'craft' && focusTarget.previewCraft === fc.set) {
      const pieces = deps.wardrobeEnsemble(fc.set);
      if (pieces.length && pieces.every(piece => S.owned.includes(piece.id))) {
        w.trialSet = fc.set;
        for (const piece of pieces) w.preview[piece.cat] = piece.id;
      }
    } else if (!focusTarget.selectOnly) w.preview[fc.cat] = fc.id;
  } else {
    w.sel = S.outfit[w.cat];
  }
  w.char.setLook(outfitToLook(w.preview, { fabricThumb: S.dye?.dressPrints?.[w.preview.dress]?.thumb }));
  w.applyMaterialMood();
  w.faceStage(momo ? 0 : .24);
  const shop = mode === 'shop';
  w.scene.background.set(shop ? '#e6dcfb' : '#ffdce8');
  w.scene.fog.color.set(shop ? '#e6dcfb' : '#ffdce8');
  w.coinEl = h('span', { class: 'num' }, fmt(S.coins));
  const navHoriz = (e) => navButtonsHoriz(e, true);
  const navBtns = navigateButtonGrid;
  w.tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': '服饰分类', onkeydown: navHoriz });
  w.grid = h('div', {
    class: 'wgrid', role: 'group', 'aria-label': '试穿列表', onkeydown: navBtns,
    onfocusin: e => {
      const previous = w.grid.querySelector('.item[tabindex="0"]');
      if (previous) previous.tabIndex = -1;
      e.target.tabIndex = 0;
    },
  });
  w.foot = h('div', { class: 'wfoot' });
  w.styleEl = h('div', { class: 'wstyles bento-row-card' });
  w.bonusBar = h('div', { class: 'wbonus bento-row-card' });
  w.setFxEl = setEffectChip(w.preview);
  w.subjectTabs = h('div', { class: 'wsubjects', 'aria-label': '换装角色', onkeydown: navHoriz });
  w.hint = h('div', { class: 'whint' }, momo ? '拖动画面旋转大喵' : '拖动画面旋转暖暖');
  w.count = h('p', { class: 'wcount', role: 'status' });
  w.detailEl = h('div', { class: 'wdetail bento-row-card' });
  w.toolsButton = h('button', { type: 'button', class: 'wtools-toggle', 'aria-expanded': 'false', 'aria-controls': 'wardrobe-tools', onclick: () => w.toggleTools() }, svg('hanger'), h('span', {}, '搭配工具'));
  w.toolsEl = h('section', { id: 'wardrobe-tools', class: 'wtools', hidden: true, 'aria-label': '搭配工具' },
    h('div', { class: 'wtools-head bento-stat-bar' }, h('h3', {}, '搭配工具'), h('button', { type: 'button', class: 'wtools-close', 'aria-label': '返回服饰列表', onclick: () => w.toggleTools(false) }, '返回列表')),
    h('div', { class: 'wtools-actions', onkeydown: navBtns },
      h('button', { type: 'button', class: 'btn sm wwork bento-tile', onclick: () => { audio.sfx('click'); w.workPanel(); } }, svg('hanger'), '上班方案'),
      h('button', { type: 'button', class: 'btn alt sm watelier bento-tile', 'data-wardrobe-atelier': '', onclick: () => { audio.sfx('click'); w.atelierPanel(); } }, svg('palette'), '造型工坊'),
      h('button', { type: 'button', class: 'btn gold sm bento-tile', onclick: () => { audio.sfx('click'); w.contestPanel(); } }, svg('sparkles'), '今日搭配赛')),
    w.bonusBar, w.setFxEl, w.detailEl, w.styleEl);
  w.styleFilter = deps.STYLES?.[focusTarget?.styleFilter] ? focusTarget.styleFilter : 'all';
  w.filterBar = h('div', { class: 'wfilters', 'aria-label': '风格与拥有状态筛选', onkeydown: navHoriz });
  w.finder = deps.wardrobeFinder(w, deps);
  w.zoomBtn = h('button', {
    type: 'button', class: 'wstage-tool', 'data-stage-zoom': '', 'aria-pressed': 'false', title: '远近景镜头切换',
    onclick: () => w.toggleStageZoom?.(),
  }, svg('camera'), h('span', {}, '近景'));
  w.stageBar = h('div', { class: 'wstage-bar', role: 'toolbar', 'aria-label': '3D 试衣舞台控制', onkeydown: navBtns },
    w.zoomBtn,
    h('button', { type: 'button', class: 'wstage-tool', 'data-stage-spin': '', title: '旋转展示', onclick: () => w.stepStageSpin?.(1) }, svg('rotate'), h('span', {}, '旋转')),
    h('button', { type: 'button', class: 'wstage-tool', 'data-stage-random': '', title: '随机试搭已拥有服饰', onclick: () => w.randomPreviewOutfit?.() }, svg('sparkles'), h('span', {}, '随机')),
    h('button', { type: 'button', class: 'wstage-tool', 'data-stage-reset': '', title: '换上初始穿搭', onclick: () => w.resetPreviewOutfit?.() }, svg('reroll'), h('span', {}, '初始')));
  w.restoreBtn = h('button', { type: 'button', class: 'wstage-pill wrestore', 'data-stage-restore': '', hidden: true,
    title: '换回进门时的穿搭，已购买的衣服仍然保留', onclick: () => {
      if (!w.restoreEntry()) return;
      const target = w.grid.hidden ? w.toolsButton : w.grid.querySelector('.item.sel') || w.tabs.querySelector('.on');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    } }, svg('reroll'), '穿回原搭');
  w.stageEl = h('div', { class: 'wstage', 'aria-label': '3D 试衣舞台' },
    h('div', { class: 'wleft', onkeydown: navBtns },
      h('div', { class: 'wreturn' },
        h('button', { type: 'button', class: 'btn alt wback-btn', onclick: () => { audio.sfx('click'); w.game.closeWardrobe(); } }, svg('back'), w._returnBack?.backLabel ? `返回${w._returnBack.backLabel}` : (shop ? '离开小屋 · 返回' : '换好了 · 返回')),
        w.restoreBtn),
      h('div', { class: 'wstage-bento', 'aria-label': '衣橱快捷入口' },
        h('button', { type: 'button', class: 'wstage-pill', 'data-stage-momo': '', onclick: () => w.setSubject(w.subject === 'momo' ? 'nikki' : 'momo') }, svg('paw'), h('span', {}, '大喵斗篷')),
        h('button', { type: 'button', class: 'wstage-pill', 'data-stage-atelier': '', onclick: () => { audio.sfx('click'); w.atelierPanel(); } }, svg('scissors'), h('span', {}, '造型工坊')),
        h('button', { type: 'button', class: 'btn gold sm wcontest-btn', onclick: () => { audio.sfx('click'); w.contestPanel(); } }, svg('trophy'), '今日搭配赛'))),
    w.hint,
    w.stageBar);
  w.panel = h('div', { class: 'panel card' },
    h('div', { class: 'head' },
      h('div', { class: 'whead-title' }, h('h2', {}, shop ? '搭配小屋' : '我的衣橱'), w.count),
      w.subjectTabs,
      h('div', { class: 'whead-actions' }, w.finder.button, h('div', { class: 'pill coin' }, h('img', { src: coinIco() }), w.coinEl))),
    h('div', { class: 'wbody' },
      h('aside', { class: 'wrail', 'aria-label': '服饰分类和工具' }, h('div', { class: 'wnav' }, w.tabs), w.toolsButton),
      h('div', { class: 'wlist' }, w.filterBar, w.finder.bar, w.grid, w.toolsEl)), w.foot);
  w.el = h('div', { class: 'wardrobe' + (momo ? ' momo-mode' : ''), 'data-mode': mode }, w.stageEl, w.panel);
  ui.root.append(w.el);
  w.offCoins && w.offCoins();
  w.offCoins = bus.on('coins', (t) => w.coinEl && (w.coinEl.textContent = fmt(t)));
  w.renderSubjects();
  w.renderTabs();
  w.renderGrid();
  w.renderFoot();
  w.renderStyles();
  w.syncStageOffset?.();
  if (!ui.modals) (w.tabs.querySelector('.on') || w.el.querySelector('button'))?.focus?.({ preventScroll: true });
}

export function toggleWardrobeTools(w, open = w.toolsEl.hidden, { silent = false } = {}, deps) {
  if (!w.canEditOutfit()) return false;
  const hadFocusInside = !open && w.toolsEl?.contains?.(document.activeElement);
  if (open && w.finder.active) {
    w.finder.reset();
    w.renderGrid();
    w.renderFoot();
  }
  w.toolsEl.hidden = !open;
  w.grid.hidden = open;
  if (w.filterBar) w.filterBar.hidden = open || w.subject === 'momo';
  w.toolsButton.setAttribute('aria-expanded', String(open));
  w.toolsButton.classList.toggle('on', open);
  if (open && !silent) w.toolsEl.querySelector('.wwork, button:not([disabled])')?.focus?.({ preventScroll: true });
  else if (!open && (!silent || hadFocusInside)) w.toolsButton.focus({ preventScroll: true });
  w.syncStageOffset?.();
  if (!silent) deps.audio.sfx('tab');
  return true;
}

export function renderWardrobeTabs(w, deps) {
  const { STYLES, CATS, h, audio } = deps;
  if (w.filterBar) {
    w.finder.button.hidden = w.subject === 'momo';
    w.filterBar.hidden = !w.toolsEl?.hidden || w.subject === 'momo' || w.finder.active;
    if (w.subject !== 'momo') {
      const hadFilterFocus = w.filterBar?.contains?.(document.activeElement);
      const opts = [['all', '全部'], ['owned', '已拥有'], ...Object.entries(STYLES).map(([k, s]) => [k, s.name])];
      w.filterBar.replaceChildren(...opts.map(([id, label]) => h('button', {
        type: 'button', class: 'wfilter-chip' + (w.styleFilter === id ? ' on' : ''),
        'data-wardrobe-filter': id, 'aria-pressed': String(w.styleFilter === id),
        onclick: () => { audio.sfx('tab'); w.styleFilter = id; w.grid.scrollTop = 0; w.renderTabs(); w.renderGrid(); },
      }, label)));
      if (hadFilterFocus) w.filterBar.querySelector(`[data-wardrobe-filter="${w.styleFilter}"]`)?.focus?.({ preventScroll: true });
    }
  }
  const hadTabFocus = w.tabs?.contains?.(document.activeElement);
  const prevMomoView = hadTabFocus ? document.activeElement?.getAttribute?.('data-momo-view') : null;
  if (w.subject === 'momo') {
    w.tabs.replaceChildren(...[['front', '看正面', 0], ['back', '看背面', Math.PI]].map(([id, label, angle]) =>
      h('button', { type: 'button', 'data-momo-view': id, onclick: () => { w.faceStage(angle); audio.sfx('tab'); } }, label)),
    h('span', { class: 'momo-free' }, w.mode === 'shop' ? '经典免费 · 新斗篷先试穿再购买' : '已拥有可穿戴 · 未购仅预览'));
    if (prevMomoView) w.tabs.querySelector(`[data-momo-view="${prevMomoView}"]`)?.focus?.({ preventScroll: true });
    return;
  }
  w.tabs.replaceChildren(...CATS.map((c) =>
    h('button', { type: 'button', class: c.id === w.cat ? 'on' : '', 'data-wardrobe-category': c.id, 'aria-pressed': c.id === w.cat ? 'true' : 'false', onclick: () => { audio.sfx('tab'); w.finder.reset(); w.cat = c.id; w.sel = w.preview[c.id]; w.grid.scrollTop = 0; if (!w.toolsEl.hidden) w.toggleTools(false, { silent: true }); w.renderTabs(); w.renderGrid(); w.renderFoot(); } }, c.name)));
  if (hadTabFocus) w.tabs.querySelector(`[data-wardrobe-category="${w.cat}"]`)?.focus?.({ preventScroll: true });
}

function ownedLabel(item, S) {
  return S.outfit[item.cat] === item.id ? '穿戴中' : '已拥有';
}

// 单件试穿只改变选择和穿戴。换分类、购买或从委托跳转仍按当前筛选完整重建。
function updateClothChoice(w, card, { S, CLOTH }) {
  if (!card || !w.grid.contains(card)) return w.renderGrid();
  const affected = new Set(w.grid.querySelectorAll('.sel, .worn, [tabindex="0"]'));
  affected.add(card);
  for (const button of affected) {
    const item = CLOTH[button.dataset.clothId];
    const selected = w.sel === item.id;
    button.classList.toggle('sel', selected);
    button.classList.toggle('worn', S.outfit[item.cat] === item.id);
    button.setAttribute('aria-pressed', String(selected));
    button.tabIndex = selected ? 0 : -1;
    const badge = button.querySelector('.own');
    if (!badge) continue;
    badge.textContent = ownedLabel(item, S);
    button.setAttribute('aria-label', `${item.name}，${badge.textContent}`);
  }
}

export function renderWardrobeGrid(w, deps) {
  const { S, MOMO_CLOAKS, Momo, icon, STYLES, SETS, clothIcon, priceTag, h } = deps;
  w.gridIcons?.dispose();
  const icons = w.gridIcons = deps.createIconLoader(w.grid);
  const scrollTop = w.grid.scrollTop;
  const hadGridFocus = w.grid?.contains?.(document.activeElement);
  if (w.subject === 'momo') {
    const session = w.momoSession;
    w.count.textContent = `已收集 ${MOMO_CLOAKS.filter(it => w.ownsMomo(it.id)).length} / ${MOMO_CLOAKS.length} 件斗篷`;
    w.grid.replaceChildren(...MOMO_CLOAKS.map((it) => h('button', {
      type: 'button', tabindex: '-1', class: 'item momo-item' + (w.ownsMomo(it.id) ? '' : ' locked') + (w.momoSel === it.id ? ' sel' : '') + (S.momoCloak === it.id ? ' worn' : ''),
      'data-momo-cloak': it.id, 'aria-pressed': w.momoSel === it.id ? 'true' : 'false',
      style: { '--style-c': it.color || '#f3b855' },
      onclick: e => w.grid.contains(e.currentTarget) && w.pickMomo(it.id, session),
    }, h('div', { class: 'pic', style: { '--bg': it.color + '33' } },
      icons.image(() => icon('momo-cloak:' + it.id, () => new Momo(it.id).root, { yaw: 0.28, pitch: 0.10, zoom: 1.12 }), { alt: it.name })),
    h('b', { class: 'setn' }, it.name), w.ownsMomo(it.id) ? h('span', { class: 'own' }, S.momoCloak === it.id ? '穿戴中' : it.price ? '已拥有' : '免费') : w.mode === 'shop' ? priceTag(it.price) : h('span', { class: 'momo-unowned' }, '仅试穿'))));
    restoreWardrobeGrid(w, scrollTop, hadGridFocus);
    return;
  }
  const inventory = new Set(S.owned);
  const items = w.finder.items(inventory);
  w.count.textContent = `${w.finder.active ? '全部位' : '当前分类'} · 已有 ${items.filter(it => inventory.has(it.id)).length} / ${items.length} 件`;
  w.grid.replaceChildren(...(items.length ? items.map((it) => {
    const owned = inventory.has(it.id);
    const st = it.style && STYLES[it.style];
    const barColor = STYLE_BAR_COLORS[it.style] || st?.color || '#f3b855';
    const none = it.acc === 'none' || it.back === 'none';
    const setName = it.set && SETS[it.set] ? SETS[it.set].name : '';
    const shortName = it.name.split('·').pop();
    const label = w.finder.active ? shortName : setName || shortName;
    return h('button', {
      type: 'button', tabindex: '-1',
      class: 'item' + (owned ? '' : ' locked') + (w.sel === it.id ? ' sel' : '') + (S.outfit[it.cat] === it.id ? ' worn' : ''),
      style: { '--style-c': barColor },
      onclick: e => w.grid.contains(e.currentTarget) && w.pick(it, e.currentTarget),
      'data-cloth-id': it.id,
      'aria-pressed': w.sel === it.id ? 'true' : 'false',
      'aria-label': owned ? `${it.name}，${ownedLabel(it, S)}` : `${it.name}，试穿，售价 ${it.price} 噗灵`,
      title: `${it.name} · ${owned ? '点选穿戴' : '点选试穿'}`,
    },
      w.finder.active ? h('span', { class: 'dot', style: { '--c': barColor } }, deps.CATS.find(c => c.id === it.cat)?.name)
        : st && h('span', { class: 'dot', style: { '--c': barColor } }, st.name),
      h('div', { class: 'pic', style: { '--bg': st ? barColor + '28' : '#fff3f7' } }, none ? h('div', { class: 'none' }) : icons.image(() => clothIcon(it.id), { alt: it.name })),
      h('span', { class: 'setn' + (setName ? '' : ' piece-name') }, label),
      owned ? h('span', { class: 'own' }, ownedLabel(it, S)) : priceTag(it.price));
  }) : [h('p', { class: 'wempty' }, w.finder.active ? '没找到。换个词或取消「只看已有」筛选。' : '这里还没有对应的服饰，切回「全部」看看吧。')]));
  restoreWardrobeGrid(w, scrollTop, hadGridFocus);
}

export function renderWardrobeFoot(w, deps) {
  const { S, momoCloak, priceTag, fmt, CLOTH, STYLES, SETS, clothSource, audio, h } = deps;
  const hadFootFocus = w.foot?.contains?.(document.activeElement);
  if (w.subject === 'momo') {
    const it = momoCloak(w.momoSel), owned = w.ownsMomo(it.id), session = w.momoSession;
    const action = owned ? h('button', { type: 'button', class: 'btn alt momo-buy', disabled: true }, '穿戴中') : w.mode === 'shop'
      ? h('button', { type: 'button', class: 'btn gold momo-buy', 'data-buy-momo': it.id, onclick: e => w.foot.contains(e.currentTarget) && w.buyMomo(it.id, session) }, '购买 ', priceTag(it.price))
      : h('button', { type: 'button', class: 'btn momo-buy', 'data-goto-boutique': it.id, onclick: e => {
        if (!w.foot.contains(e.currentTarget) || !w.canEditMomo(session)) return;
        audio.sfx('click'); w.gotoBoutique({ subject: 'momo', momoSel: it.id });
      } }, '去搭配小屋看看');
    w.detailEl.replaceChildren(...[
      h('b', {}, it.name),
      h('p', {}, it.note),
      it.story && h('p', { class: 'wdetail-story' }, `「${it.story}」`),
      h('p', {}, owned ? '已拥有，点选即可换装' : `仅试穿，不改变随行大喵 · ${fmt(it.price)} 噗灵`)].filter(Boolean));
    w.foot.replaceChildren(h('div', { class: 'momo-detail', title: it.story || it.note },
      h('b', {}, it.name),
      h('div', { class: 'wfoot-meta' },
        h('span', { class: 'wfoot-chip style', style: { '--c': it.color || '#f3b855' } }, '大喵斗篷'),
        h('span', { class: 'wfoot-chip resonance' }, '双人展示呼应'),
        h('span', { class: 'wfoot-chip source' }, it.id === 'classic' ? '初始拥有' : owned ? '已购收藏' : '搭配小屋有售')),
      it.story && h('span', { class: 'w-foot-lore' }, it.story),
      h('p', {}, it.note),
      h('small', { class: owned ? '' : 'momo-preview-note' }, owned ? it.id === 'classic' ? '经典款永久免费' : '已拥有，点选即可换装' : `仅试穿，不改变随行大喵 · ${fmt(it.price)} 噗灵`)), action);
    if (hadFootFocus) (w.foot.querySelector('button:not([disabled])') || w.grid?.querySelector(`[data-momo-cloak="${w.momoSel}"]`))?.focus?.({ preventScroll: true });
    return;
  }
  if (w.finder.active && !w.grid.querySelector('.item.sel')) {
    w.foot.replaceChildren(h('p', { class: 'info' }, '点选已拥有的单品可穿戴，未购买的单品可试穿。'));
    return;
  }
  const it = CLOTH[w.sel] || CLOTH[w.preview[w.cat]] || CLOTH[S.outfit[w.cat]];
  if (!it) return;
  w.sel = it.id;
  const owned = S.owned.includes(it.id);
  const worn = S.outfit[it.cat] === it.id;
  const st = it.style && STYLES[it.style];
  const barColor = STYLE_BAR_COLORS[it.style] || st?.color || '#f3b855';
  const setDef = it.set ? SETS[it.set] : null;
  const pieces = deps.wardrobeEnsemble(it.set);
  const fitting = pieces.filter(c => w.preview[c.cat] === c.id).length;
  const collected = pieces.filter(c => S.owned.includes(c.id)).length;
  const complete = pieces.length > 0 && collected === pieces.length;
  const srcInfo = clothSource(it);
  const setReady = pieces.length > 0 && pieces.every(c => !c.only || S.owned.includes(c.id));
  const canAssemble = setReady && (fitting < pieces.length || complete && pieces.some(c => S.outfit[c.cat] !== c.id));
  const trialCraft = it.only === 'craft' && w.trialSet === it.set && fitting === pieces.length && canAssemble;
  const showPreview = Object.values(w.preview).some(id => !S.owned.includes(id));
  const active = e => w.foot.contains(e.currentTarget) && w.sel === it.id;
  const actions = [];
  if (canAssemble) actions.push(h('button', {
    type: 'button', class: 'btn alt sm', 'data-try-set': it.set,
    title: setDef?.craft ? '换上这套制作图纸中的全部五件' : complete ? '换上这套发型、衣裙和鞋袜' : '只看发型、衣裙和鞋袜的搭配效果，不购买',
    onclick: e => active(e) && w.tryEnsemble(it.set),
  }, complete ? '穿整套' : '试整套'));
  const dressing = trackedDressPlan(deps, w.mode);
  const plan = dressing?.();
  if (owned && worn && dressing) actions.push(h('button', {
    type: 'button', class: 'btn sm', 'data-request-next': plan?.focus.sel || 'done',
    onclick: e => {
      if (!active(e) || !w.canEditOutfit()) return;
      const current = dressing();
      if (current && current.focus.sel === plan?.focus.sel) showSuggestedPiece(w, current, deps);
      else if (!current && !plan) w.game.closeWardrobe();
      else w.renderFoot();
    },
  }, plan ? '再看' + plan.next.label : '换好了'));
  else if (owned && worn) actions.push(h('button', { type: 'button', class: 'btn alt sm', 'data-foot-work': '',
    onclick: e => active(e) && w.workPanel() }, '上班方案'));
  else if (owned) actions.push(h('button', { type: 'button', class: 'btn sm', onclick: e => active(e) && w.wear(it) }, '穿上'));
  else if (it.only) actions.push(h('span', { class: 'w-only' }, srcInfo.label));
  else if (w.mode === 'shop') actions.push(h('button', {
    type: 'button', class: 'btn gold sm', 'data-buy-cloth': it.id, onclick: e => active(e) && w.buy(it),
  }, '买单件 ', priceTag(it.price)));
  else actions.push(h('button', { type: 'button', class: 'btn sm', 'data-goto-boutique': it.id,
    onclick: e => { if (!active(e)) return; audio.sfx('click'); w.gotoBoutique({ cat: it.cat, sel: it.id }); } }, '去小屋'));
  const piecesText = pieces.map(c => `${c.name.split('·').pop()}${S.owned.includes(c.id) ? ' ✓' : ''}`).join(' / ');
  w.detailEl.replaceChildren(...[
    h('b', {}, it.name),
    h('p', {}, srcInfo.detail),
    setDef && pieces.length && h('p', { class: 'wdetail-resonance' }, `${setDef.name} · 已有 ${collected}/${pieces.length} 件${setDef.craft ? '' : '基本款'} · ${piecesText}`),
    it.only === 'craft' && h('p', { class: 'wdetail-craft' }, craftNote(it, deps)),
    it.story && h('p', { class: 'wdetail-story' }, it.story),
    setDef?.story && h('p', { class: 'wdetail-set-story' }, setDef.story),
  ].filter(Boolean));
  const stateText = trialCraft ? '整套试穿' : !owned ? '仅试穿' : worn ? '穿戴中' : '已拥有';
  const previewNote = trialCraft ? '选「穿整套」保存五件，直接返回会保留原搭配。' : showPreview ? '未拥有的单品只供试穿，离开时会自动换下。' : '';
  w.foot.replaceChildren(
    h('div', { class: 'info', title: [it.story, setDef?.story].filter(Boolean).join('\n') },
      h('b', {}, it.name),
      h('div', { class: 'wfoot-meta' },
        h('span', { class: 'wfoot-chip source' }, stateText),
        st && h('span', { class: 'wfoot-chip style', style: { '--c': barColor } }, st.name),
        setReady && h('span', { class: 'wfoot-chip resonance' + (fitting === pieces.length ? ' on' : '') }, `套装 ${fitting}/${pieces.length}`)),
      h('span', { class: 'w-foot-lore' }, previewNote || it.story || srcInfo.detail)),
    h('div', { class: 'wfoot-actions', onkeydown: deps.navigateButtonGrid }, actions));
  if (hadFootFocus) (w.foot.querySelector('button:not([disabled])') || w.grid?.querySelector(`[data-cloth-id="${w.sel}"]`))?.focus?.({ preventScroll: true });
}

export function renderWardrobeStyles(w, deps) {
  const { S, setEffectChip, CLOTH, STYLES, SHOPS, live, styleBonus, h } = deps;
  if (w.subject === 'momo') return;
  if (w.setFxEl) {
    const next = setEffectChip(w.preview);
    w.setFxEl.replaceWith(next);
    w.setFxEl = next;
  }
  const preview = Object.values(w.preview);
  const changed = Object.keys(w.preview).some(cat => w.preview[cat] !== S.outfit[cat]);
  w.styleEl.replaceChildren(...Object.entries(STYLES).map(([id, style]) => {
    const amount = preview.filter(piece => CLOTH[piece]?.style === id).length;
    return h('div', { class: 'chip', style: { '--c': style.color } }, h('i', {}, amount), style.name);
  }));
  w.bonusBar.replaceChildren(
    h('p', {}, h('b', {}, changed ? '试穿预估' : '风格加成'), '每件偏爱风格 +6% · 店铺有预设时优先穿预设'),
    h('div', {}, Object.values(SHOPS).filter(sh => sh.id !== 'bakery' || live.project().done).map(sh => {
      const { pct, style } = styleBonus(sh.id, w.preview);
      return h('span', { class: pct ? 'on' : '', style: { '--c': style.color } }, h('i', {}, style.name),
        sh.name, h('b', {}, `+${pct}%`));
    })));
}

export function renderWardrobeSubjects(w, deps) {
  const { h } = deps;
  const hadSubjectFocus = w.subjectTabs?.contains?.(document.activeElement);
  w.subjectTabs.replaceChildren(...[['nikki', '暖暖'], ['momo', '大喵']].map(([id, label]) =>
    h('button', { type: 'button', class: w.subject === id ? 'on' : '', 'data-wardrobe-subject': id, 'aria-label': id === 'momo' ? '大喵斗篷' : '暖暖服饰', title: id === 'momo' ? '大喵斗篷' : '暖暖服饰', 'aria-pressed': w.subject === id ? 'true' : 'false', onclick: () => w.setSubject(id) }, label)));
  const stageMomoBtn = w.el?.querySelector?.('[data-stage-momo]');
  if (stageMomoBtn) {
    stageMomoBtn.classList.toggle('on', w.subject === 'momo');
    stageMomoBtn.setAttribute('aria-pressed', String(w.subject === 'momo'));
  }
  if (hadSubjectFocus) w.subjectTabs.querySelector(`[data-wardrobe-subject="${w.subject}"]`)?.focus?.({ preventScroll: true });
}

export function setWardrobeSubject(w, id, deps) {
  const { S, normalizeMomoCloak, audio, ui } = deps;
  w.finder.reset();
  w.subject = id === 'momo' ? 'momo' : 'nikki';
  w.grid.scrollTop = 0;
  if (!w.toolsEl.hidden) w.toggleTools(false, { silent: true });
  const momo = w.subject === 'momo';
  w.momoSel = normalizeMomoCloak(S.momoCloak);
  w.momo.setCloak(w.momoSel);
  w.el.classList.toggle('momo-mode', momo);
  w.holder.visible = !momo;
  w.momo.root.visible = momo;
  w.faceStage(momo ? 0 : .24);
  w.hint.textContent = momo ? '拖动画面旋转大喵 · 正面背面都能看' : '拖动画面可以旋转暖暖';
  w.renderSubjects();
  w.renderTabs();
  w.renderGrid();
  w.renderFoot();
  w.renderStyles();
  audio.sfx('tab');
  if (momo) ui.tutorial('momo', false, { valid: () => w.active && w.subject === 'momo' });
}

export function pickWardrobeMomo(w, id, session, deps) {
  const { MOMO_CLOAK_IDS, audio } = deps;
  if (!w.canEditMomo(session) || !MOMO_CLOAK_IDS.includes(id)) return false;
  w.momoSel = id;
  if (w.ownsMomo(id)) return w.wearMomo(id, session);
  w.momo.setCloak(id);
  audio.sfx('tab');
  w.renderGrid();
  w.renderFoot();
  return true;
}

export function wearWardrobeMomo(w, id, session, deps) {
  const { S, normalizeMomoCloak, save, audio } = deps;
  if (!w.canEditMomo(session) || !w.ownsMomo(id)) return false;
  const changed = normalizeMomoCloak(S.momoCloak) !== id;
  w.momoSel = id;
  S.momoCloak = id;
  w.momo.setCloak(id);
  w.game.town?.momo?.setCloak(id);
  save();
  audio.sfx(changed ? 'equip' : 'tab');
  w.renderGrid();
  w.renderFoot();
  return true;
}

export function buyWardrobeMomo(w, id, session, deps) {
  const { S, MOMO_CLOAK_IDS, momoCloak, spend, normalizeMomoOwned, save, audio, ui, bus } = deps;
  if (!w.canEditMomo(session) || w.mode !== 'shop' || w.momoSel !== id || !MOMO_CLOAK_IDS.includes(id) || w.buyingMomo) return false;
  if (w.ownsMomo(id)) { ui.toast('已经拥有这件斗篷，不用重复购买'); return false; }
  const it = momoCloak(id);
  w.buyingMomo = true;
  try {
    if (!spend(it.price)) return false;
    S.momoOwned = [...normalizeMomoOwned(S.momoOwned), id];
    w.wearMomo(id, session);
    save();
    audio.sfx('buy');
    ui.toast(`买下了大喵的「${it.name}」`);
    bus.emit('momoOwned', id);
    return true;
  } finally { w.buyingMomo = false; }
}

export function openWardrobeShareCard(w, index, uiRef, deps) {
  const { S, CLOTH, SETS, shareCard, h, audio, ui } = deps;
  const targetUi = uiRef || ui;
  const card = shareCard(S, index, { cloth: CLOTH, sets: SETS });
  if (!card) return null;
  let modal;
  const palette = h('div', { class: 'atelier-card-palette' }, card.palette.map((hex) => h('i', { style: { '--c': hex } })));
  const body = h('div', { class: 'atelier-share' },
    h('div', { class: 'atelier-card bento-row-card', 'data-atelier-card': String(index), style: { '--c': card.cover } },
      h('h3', {}, card.title),
      h('p', { class: 'atelier-card-occasion' }, `${card.occasion} · ${card.text.split('｜').slice(2).join('｜')}`),
      h('div', { class: 'atelier-card-parts' }, card.parts.map((part) => h('span', { class: 'atelier-card-part bento-tile' }, `${part.catName}：${part.name}`))),
      palette,
      card.story ? h('p', { class: 'atelier-card-story' }, card.story) : null),
    h('p', { class: 'tk-note' }, card.note),
    h('div', { class: 'work-btns', onkeydown: (e) => navButtonsHoriz(e, false, (k) => audio.sfx(k)) },
      h('button', {
        type: 'button', class: 'btn gold sm', 'data-atelier-card-save': '',
        onclick: () => {
          try {
            const canvas = document.createElement('canvas'); audio.sfx('click');
            canvas.width = card.width; canvas.height = card.height;
            const g = canvas.getContext('2d');
            g.fillStyle = card.cover; g.fillRect(0, 0, card.width, card.height);
            g.fillStyle = 'rgba(255,248,251,.92)'; g.fillRect(28, 28, card.width - 56, card.height - 56);
            g.fillStyle = '#912d58'; g.font = 'bold 34px "Microsoft YaHei", sans-serif';
            g.fillText(card.title, 56, 96);
            g.font = '18px "Microsoft YaHei", sans-serif'; g.fillStyle = '#88355a';
            g.fillText(`${card.occasion}｜${card.parts.map((part) => part.name).join('、')}`, 56, 136);
            card.palette.forEach((hex, i) => { g.fillStyle = hex; g.fillRect(56 + i * 46, 160, 38, 38); });
            g.fillStyle = '#a34870'; g.font = '15px "Microsoft YaHei", sans-serif';
            const storyLines = String(card.story || '').match(/.{1,34}/g) || [];
            storyLines.slice(0, 4).forEach((line, i) => g.fillText(line, 56, 238 + i * 24));
            const url = canvas.toDataURL('image/png');
            const link = document.createElement('a');
            link.href = url; link.download = `造型作品卡-${card.title}.png`;
            document.body.append(link); link.click(); link.remove();
            targetUi?.toast?.('作品卡已保存到下载目录');
          } catch (error) { targetUi?.toast?.('这张作品卡暂时存不下来，可以截图保存'); }
        },
      }, '保存为图片'),
      h('button', { type: 'button', class: 'btn alt sm', onclick: () => { const backBtn = modal?.veil?.querySelector('.mback'); if (backBtn) { backBtn.click(); return; } audio.sfx('click'); modal?.close(true); } }, '关上')));
  w.workModal?.close(true);
  modal = ui.modal(body, { ribbon: '造型作品卡', cls: 'live-modal', onClose: () => { if (w.workModal === modal) w.workModal = null; } });
  w.workModal = modal;
  body.querySelector('[data-atelier-card-save]')?.focus?.({ preventScroll: true });
  return modal;
}

export async function gotoWardrobeBoutique(w, deps, target = null) {
  const { S, ui } = deps;
  if (!w.canEditOutfit()) return false;
  const nextFocus = target || (w.subject === 'momo' ? { subject: 'momo', momoSel: w.momoSel } : { cat: w.cat, sel: w.sel });
  if (w.mode === 'shop') {
    w.workModal?.close(true);
    return true;
  }
  const prevReturn = w._returnBack;
  w.workModal?.close(true);
  await w.game.closeWardrobe({ skipReturn: true });
  if (deps.S !== S || w.active) return false;
  w._focusTarget = nextFocus;
  const backFn = prevReturn && typeof prevReturn.onBack === 'function'
    ? () => ui.withBack(prevReturn.onBack, prevReturn.backLabel, () => w.game.openWardrobe('closet'))
    : () => w.game.openWardrobe('closet');
  await ui.withBack(backFn, '我的衣橱', () => w.game.openWardrobe('shop'));
  return true;
}

function albumPreviewNote(w, saved, count, { S, CATS, CLOTH, ALBUM_LIMIT }) {
  const progress = `已收录 ${count}/${ALBUM_LIMIT} 套`;
  const missing = CATS.filter(({ id }) => w.preview[id] !== saved[id]);
  if (missing.length === 1) {
    const { id, name } = missing[0];
    return `${progress} · 试穿中的${name}未拥有，将收录「${CLOTH[saved[id]].name}」。`;
  }
  if (missing.length) return `${progress} · ${missing.map(c => c.name).join('、')}仅试穿，收录时沿用身上对应单品。`;
  const changed = CATS.some(({ id }) => saved[id] !== S.outfit[id]);
  return progress + (changed ? ' · 试穿中，收录不会换装。点「换上」才穿出门。' : ' · 现在展示的是身上这套。');
}

function atelierPrintCard(w, card, onWear, deps) {
  const { S, h, clothIcon } = deps;
  const { dressId, owned } = card;
  const worn = S.outfit.dress === dressId;
  const shown = w.preview.dress === dressId;
  let note = shown ? '仅在预览，还没换上' : '已拥有';
  let action = '换上这条印花裙';
  if (!owned) {
    note = '先收集这条裙子';
    action = '尚未拥有';
  } else if (worn) {
    note = shown ? '已换上' : '身上穿着这条，正在预览别款';
    action = shown ? '穿着中' : '显示身上这条';
  }
  return h('div', { class: 'atelier-mat bento-tile' + (worn ? ' on' : ''), 'data-atelier-material': dressId },
    h('div', { class: 'atelier-mat-pic' }, h('img', { src: clothIcon(dressId), alt: card.dress.name })),
    h('div', { class: 'atelier-mat-info' },
      h('b', {}, card.name), h('p', {}, card.dress.name),
      h('small', {}, [note, craftNote(card.dress, deps)].filter(Boolean).join(' · '))),
    h('button', {
      type: 'button', class: 'btn sm', 'data-atelier-wear-material': dressId, 'aria-pressed': String(worn),
      disabled: !owned || (worn && shown), onclick: e => onWear(e.currentTarget, card),
    }, action));
}

export function openWardrobeAtelierPanel(w, initialTab = 'themes', opts = {}, deps) {
  const {
    THREE, S, CLOTH, STYLES, SETS, save, audio, fx, ui, h, clothIcon,
    ATELIER_DETAILS, ATELIER_THEMES, atelierBook, atelierTheme, atelierThemeReport, atelierMaterialCards,
    ALBUM_OCCASIONS, ALBUM_COVERS, ALBUM_LIMIT, ALBUM_NAME_MAX, albumEntries, albumWishlist, wishlistCandidates,
    MATERIAL_SHEEN, outfitMaterials, outfitMixReport, momoThemePreset, duoShowcase, tasteProfile,
  } = deps;
  const outerBack = ui._pendingModalBack;
  const book = atelierBook(S);
  const theme = () => atelierTheme(book.theme);
  const body = h('div', { class: 'workp atelier-panel', onkeydown: (e) => navWorkGroupHoriz(e, audio) });
  let tab = typeof initialTab === 'string' ? initialTab : 'themes';
  const draft = { name: '', occasion: 'tea', cover: ALBUM_COVERS[0] };
  const stageCloak = () => w.subject === 'momo' ? (w.momoSel || deps.S.momoCloak) : deps.S.momoCloak;
  let displayCloak;
  const selectTab = id => {
    if (tab === id) return;
    if (tab === 'duo') {
      displayCloak = undefined;
      w.momo?.setCloak(stageCloak());
    }
    tab = id;
    audio.sfx('tab');
    body.scrollTop = 0;
    render();
  };
  let modal;
  const base = () => (w.mode === 'shop' ? '#e6dcfb' : '#ffdce8');
  const wearThemeTone = () => { w.scene.background.set(theme().tone); w.scene.fog.color.set(theme().tone); };
  const wearPrint = (button, card) => {
    if (w.workModal !== modal || !body.contains(button)) return;
    const worn = S.outfit.dress === card.dressId;
    if (!w.wearMaterial(card.dressId)) return;
    ui.toast?.((worn ? '已显示身上的' : '已换上') + '「' + card.name + '」印花裙');
    render();
  };
  const render = () => {
    const prevScroll = body.scrollTop;
    const activeEl = body.contains?.(document.activeElement) ? document.activeElement : null;
    const focusAttr = activeEl ? ['data-atelier-tab', 'data-atelier-pick', 'data-atelier-badge', 'data-atelier-wear-material', 'data-atelier-detail-on', 'data-atelier-detail-off', 'data-atelier-cover', 'data-atelier-album-save', 'data-atelier-album-apply', 'data-atelier-album-card', 'data-atelier-album-remove', 'data-atelier-boutique', 'data-atelier-wish-toggle', 'data-atelier-duo-pick', 'data-atelier-taste-remember'].find((a) => activeEl.hasAttribute(a)) : null;
    const focusVal = focusAttr ? activeEl.getAttribute(focusAttr) : null;
    const ctx = w.atelierRuleContext();
    const report = atelierThemeReport(theme(), ctx);
    const tabs = h('div', { class: 'atelier-tabs', role: 'tablist', 'aria-label': '造型工坊分类', onkeydown: (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const btns = [...tabs.querySelectorAll('button:not([disabled])')]; const idx = btns.indexOf(document.activeElement); if (idx < 0 || btns.length < 2) return; e.preventDefault(); const next = btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]; next?.focus({ preventScroll: true }); next?.click(); } }, ...[
      ['themes', '主题造型'], ['materials', '可染材质'], ['texture', '材质辨识'], ['details', '细节开关'], ['album', '穿搭册'], ['wishlist', '心愿·来源'],
      ['mix', '混搭解读'], ['duo', '双人展示'], ['taste', '我的偏好'],
    ].map(([id, label]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(tab === id), class: 'wfilter-chip' + (tab === id ? ' on' : ''), 'data-atelier-tab': id,
      'aria-pressed': String(tab === id),
      onclick: () => selectTab(id),
    }, label)));
    const entries = tab === 'album' ? albumEntries(S) : null;
    const intro = entries ? albumPreviewNote(w, ctx.outfit, entries.length, deps)
      : tab === 'duo' ? `斗篷只作展示，大喵出门时仍穿「${deps.momoCloak(S.momoCloak).name}」。`
      : '这里不评分、不发奖励，只帮你把「想穿成什么样」说清楚。搭配赛与店铺加成都按原规则计算。';
    const sections = [h('div', { class: 'tk-head bento-stat-bar' },
      h('h2', {}, '🎨 造型工坊'),
      h('p', { 'data-atelier-status': tab, 'aria-live': 'polite' }, intro),
      tabs)];
    if (tab === 'themes') {
      sections.push(h('div', { class: 'atelier-themes' }, ATELIER_THEMES.map((entry) => {
        const entryReport = atelierThemeReport(entry, ctx);
        const active = entry.id === theme().id;
        const badged = book.badges.includes(entry.id);
        return h('div', { class: 'atelier-theme bento-stat-bar bento-row-card' + (active ? ' on' : ''), 'data-atelier-theme': entry.id },
          h('div', { class: 'work-top' }, h('b', {}, entry.name), badged && h('span', { class: 'tag', style: { '--c': entry.tone } }, '已点亮展示徽章')),
          h('p', { class: 'atelier-desc' }, entry.desc),
          h('div', { class: 'atelier-rules' }, entryReport.rules.map(({ rule, result }) => h('span', { class: 'atelier-rule bento-tile' + (result.ok ? ' ok' : '') },
            h('i', {}, result.ok ? '✓' : '·'), rule.label, h('em', {}, result.text)))),
          h('div', { class: 'work-btns' },
            h('button', { type: 'button', class: 'btn alt sm', 'data-atelier-pick': entry.id, 'aria-pressed': String(active), onclick: () => { if (!w.canEditOutfit()) return; book.theme = entry.id; save(); wearThemeTone(); audio.sfx('tab'); render(); } }, active ? '展示中' : '设为展示目标'),
            h('button', {
              type: 'button', class: 'btn gold sm', 'data-atelier-badge': entry.id, disabled: !entryReport.complete || badged,
              onclick: () => {
                if (!w.canEditOutfit() || !atelierThemeReport(entry, w.atelierRuleContext()).complete) return;
                book.badges = [...new Set([...book.badges, entry.id])]; save(); audio.sfx('success');
                fx.confetti(w.scene, new THREE.Vector3(0, 2.6, 0.5), 24);
                ui.toast(`点亮「${entry.name}」展示徽章；这一身已经满足全部 ${entryReport.total} 条条件`); render();
              },
            }, badged ? '徽章已点亮' : entryReport.complete ? '点亮展示徽章' : `还差 ${entryReport.total - entryReport.done} 条`)));
      })));
      sections.push(h('p', { class: 'tk-note' }, `展示目标只改变衣橱背景与徽章，不改变搭配赛评级、店铺加成或任何噗灵收支。当前进度 ${report.done}/${report.total}。`));
    }
    if (tab === 'materials') {
      const cards = atelierMaterialCards(S);
      sections.push(h('div', { class: 'atelier-materials' }, cards.length
        ? cards.map(card => atelierPrintCard(w, card, wearPrint, deps))
        : h('p', { class: 'work-none' }, '去奇想染坊做一块布，印到裙子上，就能在这里找到这条印花裙。')));
      if (cards.some(card => card.owned && card.dressId !== S.outfit.dress)) {
        sections.push(h('p', { class: 'tk-note' }, '点「换上这条印花裙」会直接更换裙装，离开衣橱后也会保留。'));
      }
    }
    if (tab === 'details') {
      const ctxDetail = ATELIER_DETAILS.map((detail) => {
        const current = CLOTH[w.preview[detail.cat]];
        const wearing = !!current && current.acc !== 'none' && current.back !== 'none';
        const savedId = book.saved[detail.cat];
        const saved = savedId && CLOTH[savedId] && S.owned.includes(savedId) ? CLOTH[savedId] : null;
        return h('div', { class: 'atelier-detail bento-row-card', 'data-atelier-detail': detail.cat },
          h('div', { class: 'work-top' }, h('b', {}, detail.label), h('span', { class: 'tag' }, wearing ? `当前：${current.name}` : '当前：不佩戴')),
          h('p', {}, saved ? `关闭后仍会记得你上次戴的「${saved.name}」，再打开时自动换回。` : '关闭后保留「不佩戴」状态；下次戴别的饰件时这里会记住它。'),
          h('div', { class: 'work-btns' },
            h('button', {
              type: 'button', class: 'btn sm' + (wearing ? ' alt' : ''), 'data-atelier-detail-on': detail.cat, disabled: wearing,
              onclick: () => { if (w.applyDetail(detail.cat, true)) { audio.sfx('tab'); render(); } },
            }, wearing ? '正在佩戴' : '重新戴上'),
            h('button', {
              type: 'button', class: 'btn sm' + (wearing ? '' : ' alt'), 'data-atelier-detail-off': detail.cat, disabled: !wearing,
              onclick: () => { if (w.applyDetail(detail.cat, false)) { audio.sfx('tab'); render(); } },
            }, wearing ? '今天先不戴' : '已收起')));
      });
      sections.push(h('div', { class: 'atelier-details' }, ctxDetail));
      sections.push(h('p', { class: 'tk-note' }, '头饰与背饰都在原有 5 槽内切换，不新增槽位、不改存档结构；穿着结果就是身上这套，离开衣橱也会保留。'));
    }
    if (tab === 'texture') {
      const mats = outfitMaterials(w.preview, CLOTH);
      sections.push(h('div', { class: 'atelier-texture bento-row-card' },
        h('div', { class: 'work-top' }, h('b', {}, '这身的材质构成'), h('span', { class: 'tag', style: { '--c': theme().tone } }, mats.mix)),
        h('div', { class: 'atelier-mat-grid' }, mats.profiles.map((entry) => h('div', { class: 'atelier-mat-row bento-tile', 'data-atelier-texture': entry.cat },
          h('span', { class: 'atelier-mat-cat' }, { hair: '发型', dress: '衣裙', shoes: '鞋袜', acc: '头饰', back: '背饰' }[entry.cat]),
          h('b', {}, entry.item.name),
          h('em', {}, entry.material.note))))));
      const mood = MATERIAL_SHEEN.find((entry) => entry.id === (w.materialMood || 'matte'));
      sections.push(h('p', { class: 'tk-note' }, `舞台灯光现在按「${mood ? mood.name : '哑光'}」主导打光；换一件裙子或头饰，光泽会跟着变。角色模型本身不改，避免和共享的 models/character.js 冲突。`));
    }
    if (entries) {
      const nameInput = h('input', { type: 'text', maxlength: String(ALBUM_NAME_MAX), value: draft.name, placeholder: '给这套造型起个名字', 'aria-label': '造型名称', class: 'atelier-input', oninput: (e) => { draft.name = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.closest('.atelier-album-form')?.querySelector('[data-atelier-album-save]')?.click(); } else if (e.key === 'Escape' && nameInput.value) { e.preventDefault(); e.stopPropagation(); audio.sfx('tab'); draft.name = ''; nameInput.value = ''; } } });
      const occasionSel = h('select', { class: 'atelier-select', 'aria-label': '场合', onchange: (e) => { draft.occasion = e.target.value; } }, ALBUM_OCCASIONS.map((entry) => h('option', { value: entry.id, selected: draft.occasion === entry.id }, entry.name)));
      sections.push(h('div', { class: 'atelier-album-form bento-row-card' }, nameInput, occasionSel,
        h('div', { class: 'atelier-covers', onkeydown: (e) => navButtonsHoriz(e, true) }, ALBUM_COVERS.map((color) => h('button', {
          type: 'button', class: 'atelier-cover' + (draft.cover === color ? ' on' : ''), style: { '--c': color }, 'data-atelier-cover': color, 'aria-pressed': String(draft.cover === color), 'aria-label': '封面颜色',
          onclick: () => { audio.sfx('tab'); draft.cover = color; render(); },
        }))),
        h('button', {
          type: 'button', class: 'btn gold sm', 'data-atelier-album-save': '', disabled: entries.length >= ALBUM_LIMIT,
          onclick: () => { if (w.saveAlbumEntry(draft)) { draft.name = ''; w.twirl?.(); fx?.sparkle?.(w.scene, new THREE.Vector3(0, 2, 0.6), 10, ['#ffffff', '#ffd76a', '#ff9fbd']); audio.sfx('success'); ui.toast('已收进穿搭册'); render(); } },
        }, entries.length >= ALBUM_LIMIT ? `最多 ${ALBUM_LIMIT} 套` : '收进穿搭册')));
      sections.push(h('div', { class: 'atelier-album' }, entries.length ? entries.map((entry, index) => h('div', { class: 'atelier-album-card bento-tile', 'data-atelier-album': index },
        h('i', { class: 'atelier-album-cover', style: { '--c': entry.cover } }),
        h('div', { class: 'atelier-album-info' },
          h('b', {}, entry.name, deps.CATS.every(({ id }) => entry.outfit[id] === S.outfit[id]) ? ' · 穿戴中' : ''),
          h('p', {}, `${ALBUM_OCCASIONS.find((occasion) => occasion.id === entry.occasion)?.name || '茶会'} · ${Object.values(entry.outfit).map((id) => CLOTH[id]?.name).filter(Boolean).slice(0, 2).join(' / ')}`),
          h('small', { class: 'atelier-album-note' }, buildAlbumNote(entry.outfit, entry.occasion, CLOTH, STYLES, SETS, ALBUM_OCCASIONS))),
        h('div', { class: 'work-btns' },
          h('button', { type: 'button', class: 'btn sm', 'data-atelier-album-apply': index, onclick: () => { if (w.applyAlbum(index)) { w.twirl?.(); fx?.sparkle?.(w.scene, new THREE.Vector3(0, 2, 0.6), 8, ['#ffffff', '#ffd76a', '#ff9fbd']); audio.sfx('tab'); ui.toast?.(`已换上「${entry.name}」`); render(); } } }, '换上'),
          h('button', { type: 'button', class: 'btn alt sm', 'data-atelier-album-card': index, onclick: () => { audio.sfx('click'); modal?.close(true); ui.withBack(() => (outerBack ? ui.withBack(outerBack.onBack, outerBack.backLabel, () => w.atelierPanel('album', { focusSel: `[data-atelier-album-card="${index}"]` })) : w.atelierPanel('album', { focusSel: `[data-atelier-album-card="${index}"]` })), '穿搭册', () => w.openShareCard(index)); } }, '作品卡'),
          h('button', { type: 'button', class: 'btn alt sm', 'data-atelier-album-remove': index, onclick: () => { if (w.removeAlbum(index)) { audio.sfx('remove'); render(); } } }, '删除')))) : h('p', { class: 'work-none' }, '还没有保存过造型。挑一身喜欢的，起个名字收进来。')));
      sections.push(h('p', { class: 'tk-note' }, `收录搭配${buildAlbumNote(ctx.outfit, draft.occasion, CLOTH, STYLES, SETS, ALBUM_OCCASIONS)} 点「换上」即可穿出门。`));
    }
    if (tab === 'wishlist') {
      const wanted = wishlistCandidates(S).slice(0, 14);
      const wish = new Set(albumWishlist(S));
      sections.push(h('div', { class: 'atelier-wish-head bento-stat-bar' },
        h('div', {}, h('b', {}, '想要但还没拥有的'), h('p', {}, '按标价从低到高列出；点「记下」加入心愿单，点「去搭配小屋」直接换到选购界面。')),
        h('button', { type: 'button', class: 'btn sm', 'data-atelier-boutique': '', onclick: () => { audio.sfx('click'); w.gotoBoutique(); } }, '去搭配小屋')));
      sections.push(h('div', { class: 'atelier-wishlist' }, wanted.length ? wanted.map(({ item, source, set }) => h('div', { class: 'atelier-wish bento-tile', 'data-atelier-wish': item.id },
        h('img', { src: clothIcon(item.id), alt: item.name }),
        h('div', { class: 'atelier-wish-info' },
          h('b', {}, item.name, h('span', { class: 'tag' }, source.label)),
          h('p', {}, source.detail || ''),
          h('small', {}, [set?.note, craftNote(item, deps)].filter(Boolean).join(' · '))),
        h('button', { type: 'button', class: 'btn alt sm' + (wish.has(item.id) ? ' on' : ''), 'data-atelier-wish-toggle': item.id, 'aria-pressed': String(wish.has(item.id)), onclick: () => { audio.sfx('tab'); w.toggleWishlist(item.id); render(); } }, wish.has(item.id) ? '已记下' : '记下'))) : h('p', { class: 'work-none' }, '能买到的都已经在衣橱里了。')));
      const wished = albumWishlist(S).map((id) => CLOTH[id]?.name || id);
      sections.push(h('p', { class: 'tk-note' }, wished.length ? `心愿单与工坊筹备：${wished.join(' · ')}` : '心愿单还是空的。'));
    }
    if (tab === 'mix') {
      const mix = outfitMixReport(w.preview, ctx);
      sections.push(h('div', { class: 'atelier-mix bento-row-card', 'data-atelier-mix': mix.kind },
        h('div', { class: 'work-top' }, h('b', {}, '这身为什么成立'), h('span', { class: 'tag', style: { '--c': theme().tone } }, mix.verdict)),
        h('p', {}, mix.line),
        h('div', { class: 'atelier-mix-groups' }, mix.groups.map((grp) => h('div', { class: 'atelier-mix-group bento-tile' },
          h('b', {}, grp.name), h('em', {}, `${grp.count} 件`)))),
        h('ul', { class: 'atelier-mix-notes' }, mix.notes.map((note) => h('li', {}, note)))));
      sections.push(h('p', { class: 'tk-note' }, mix.note));
    }
    if (tab === 'duo') {
      const preset = momoThemePreset(theme().id, S);
      const duo = duoShowcase(theme().id, w.preview, displayCloak || stageCloak(), { ...ctx, state: S });
      sections.push(h('div', { class: 'atelier-duo bento-row-card', 'data-atelier-duo': duo.cloak.id },
        h('div', { class: 'work-top' }, h('b', {}, duo.line), h('span', { class: 'tag', style: { '--c': duo.tone } }, duo.theme)),
        h('div', { class: 'atelier-duo-pair' },
          h('div', { class: 'atelier-duo-side bento-tile' }, h('i', { class: 'atelier-duo-dot', style: { '--c': duo.tone } }), h('span', {}, '暖暖：主题色')),
          h('div', { class: 'atelier-duo-side bento-tile' }, h('i', { class: 'atelier-duo-dot', style: { '--c': duo.cloak.color } }), h('span', {}, `大喵：${duo.cloak.name}`))),
        h('p', {}, preset.picks.map((pick) => `${pick.name}（${pick.why}${pick.owned ? '' : ' · 还没换到'}）`).join('；')),
        h('div', { class: 'work-btns' }, preset.picks.map((pick) => h('button', {
          type: 'button', class: 'btn sm' + (duo.cloak.id === pick.id ? '' : ' alt'), 'data-atelier-duo-pick': pick.id, 'aria-pressed': String(duo.cloak.id === pick.id),
          onclick: e => {
            if (w.workModal !== modal || !body.contains(e.currentTarget) || !w.canEditOutfit()) return;
            displayCloak = pick.id;
            w.momo?.setCloak(pick.id);
            audio.sfx('tab'); render();
          },
        }, pick.name)))));
      sections.push(h('p', { class: 'tk-note' }, duo.note));
    }
    if (tab === 'taste') {
      const profile = tasteProfile(S, ctx);
      sections.push(h('div', { class: 'atelier-taste bento-row-card', 'data-atelier-taste': String(profile.looks) },
        h('div', { class: 'work-top' }, h('b', {}, '我的偏好'), h('span', { class: 'tag' }, `${profile.looks} 套`)),
        h('p', {}, profile.line),
        profile.colors.length ? h('div', { class: 'atelier-taste-colors' }, profile.colors.map((color) => h('i', { style: { '--c': color.hex }, title: `${color.hex} ×${color.count}` }))) : null,
        profile.combos.length ? h('div', { class: 'atelier-taste-combos' }, profile.combos.map((combo, index) => h('p', { class: 'atelier-taste-combo bento-tile' }, `${index + 1}. ${combo.names.join(' / ')} ×${combo.count}`))) : null,
        h('div', { class: 'work-btns' },
          h('button', { type: 'button', class: 'btn sm', 'data-atelier-taste-remember': '', onclick: () => { if (w.rememberTasteNow()) { audio.sfx('tab'); ui.toast('已记下这一身'); render(); } else { audio.sfx('error'); ui.toast('试穿中的未拥有单品不会计入偏好'); } } }, '记下当前这一身'))));
      sections.push(h('p', { class: 'tk-note' }, profile.note));
    }
    body.replaceChildren(...sections);
    body.scrollTop = prevScroll;
    if (activeEl) {
      const companionAttr = focusAttr === 'data-atelier-detail-on' ? 'data-atelier-detail-off' : focusAttr === 'data-atelier-detail-off' ? 'data-atelier-detail-on' : null;
      const primarySel = focusAttr ? (focusVal ? `[${focusAttr}="${focusVal}"]:not([disabled])` : `[${focusAttr}]:not([disabled])`) : '';
      ((primarySel && body.querySelector(primarySel)) || (companionAttr && focusVal !== null && body.querySelector(`[${companionAttr}="${focusVal}"]:not([disabled])`)) || (focusAttr === 'data-atelier-album-save' && body.querySelector('[data-atelier-album-apply="0"]:not([disabled])')) || (focusAttr === 'data-atelier-album-remove' && body.querySelector('[data-atelier-album-remove]:last-of-type, [data-atelier-album-save]:not([disabled])')) || body.querySelector(`[data-atelier-tab="${tab}"], button:not([disabled])`))?.focus?.({ preventScroll: true });
    }
  };
  render();
  wearThemeTone();
  w.workModal?.close(true);
  modal = ui.modal(body, {
    ribbon: '造型工坊', cls: 'live-modal',
    onEscape: () => {
      if (tab !== 'themes') { selectTab('themes'); body.querySelector('[data-atelier-tab="themes"]')?.focus?.({ preventScroll: true }); return true; }
      return false;
    },
    onClose: () => {
      if (w.workModal === modal) w.workModal = null;
      if (w.scene && w.mode) { w.scene.background.set(base()); w.scene.fog.color.set(base()); }
      w.momo?.setCloak(stageCloak());
    },
  });
  w.workModal = modal;
  if (opts?.focusSel) body.querySelector(opts.focusSel)?.focus?.({ preventScroll: true });
  return modal;
}

export function openWardrobeWorkPanel(w, deps) {
  if (!w.canEditOutfit()) return false;
  const { ui, wardrobeWorkBody } = deps;
  const body = wardrobeWorkBody(w, deps);
  w.workModal?.close(true);
  const modal = ui.modal(body, { ribbon: '穿搭预设', cls: 'live-modal', onClose: () => { if (w.workModal === modal) w.workModal = null; } });
  w.workModal = modal;
  return modal;
}

export function pickWardrobeCloth(w, it, deps, card) {
  const { THREE, S, CLOTH, save, outfitToLook, audio, fx } = deps;
  if (!w.canEditOutfit() || w.subject !== 'nikki' || !it || it !== CLOTH[it.id]) return false;
  if (it.only && !S.owned.includes(it.id)) return false;
  if (w.finder.active && w.cat !== it.cat) {
    w.cat = it.cat;
    w.renderTabs();
  }
  w.sel = it.id;
  const owned = S.owned.includes(it.id);
  const changed = w.preview[it.cat] !== it.id;
  w.preview[it.cat] = it.id;
  if (owned) { S.outfit[it.cat] = it.id; save(); }
  if (changed) {
    w.char.setLook(outfitToLook(w.preview, { fabricThumb: S.dye?.dressPrints?.[w.preview.dress]?.thumb }));
    w.applyMaterialMood?.();
    audio.sfx('equip');
    w.twirl();
    fx.sparkle(w.scene, new THREE.Vector3(0, 2, 0.6), 8, ['#ffffff', '#ffd76a', '#ff9fbd']);
  } else audio.sfx('tab');
  updateClothChoice(w, card, deps);
  w.renderFoot(); w.renderStyles();
}

export function buyWardrobeCloth(w, it, deps) {
  const { THREE, S, CLOTH, spend, save, stat, bus, outfitToLook, audio, fx, ui, clothIcon } = deps;
  if (!w.canEditOutfit() || w.mode !== 'shop' || w.subject !== 'nikki' || !it || it !== CLOTH[it.id]) return false;
  if (w.sel !== it.id || it.only || S.owned.includes(it.id)) return false;
  if (!spend(it.price)) return false;
  S.owned.push(it.id);
  S.outfit[it.cat] = it.id;
  w.preview[it.cat] = it.id;
  audio.sfx('buy');
  w.char.setLook(outfitToLook(w.preview, { fabricThumb: S.dye?.dressPrints?.[w.preview.dress]?.thumb }));
  w.applyMaterialMood?.();
  w.char.setPose('cheer');
  w.poseT = 1.3;
  fx.confetti(w.scene, new THREE.Vector3(0, 2.6, 0.5), 36);
  fx.hearts(w.scene, new THREE.Vector3(2.2, 1.2, 1), 4);
  ui.toast(`买下了「${it.name}」`, { icon: clothIcon(it.id) });
  stat('bought_clothes');
  bus.emit('collection');
  save();
  w.renderGrid(); w.renderFoot(); w.renderStyles();
}
