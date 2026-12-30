// 上班搭配只读取已拥有的服饰。风格按件计数，套装效果用独立规则，二者不能直接相加。
const CORE_PIECES = ['hair', 'dress', 'shoes'];

function wardrobeOptions(deps) {
  const { S, CATS, CLOTHES, CLOTH } = deps;
  const owned = new Set(S.owned);
  const eligible = CLOTHES.filter(it => owned.has(it.id));
  const wearable = proposal => Object.fromEntries(CATS.map(({ id }) => {
    const pick = proposal?.[id];
    return [id, owned.has(pick) && CLOTH[pick]?.cat === id ? pick : S.outfit[id]];
  }));
  const sets = new Map();
  for (const it of eligible) {
    if (!it.set || !CORE_PIECES.includes(it.cat)) continue;
    if (!sets.has(it.set)) sets.set(it.set, {});
    sets.get(it.set)[it.cat] = it.id;
  }
  const complete = [...sets.values()].filter(parts => CORE_PIECES.every(id => parts[id]));
  return { eligible, wearable, complete };
}

function outfitValue(shop, outfit, { styleBonus, live }) {
  const { pct } = styleBonus(shop.id, outfit);
  const income = live.fx('bloom', outfit) + (shop.style === 'sweet' ? live.fx('far', outfit) : 0);
  const effect = live.setEffect(outfit);
  return { outfit, pct, extra: Math.round(income * 100), effect: effect?.active ? effect : null };
}

function recommend(shop, worn, options, deps) {
  const { CLOTH, CATS } = deps;
  const matching = options.eligible.filter(it => it.style === shop.style);
  const base = { ...worn };
  for (const { id } of CATS) {
    if (CLOTH[base[id]]?.style === shop.style) continue;
    const piece = matching.find(it => it.cat === id);
    if (piece) base[id] = piece.id;
  }
  // 只需要比较逐件最优与整套候选。风格分相同时先保留增收套装，再保留身上的衣服。
  const choices = [base, ...options.complete.map(parts => ({ ...base, ...parts }))];
  return choices.map(outfit => outfitValue(shop, outfit, deps))
    .sort((a, b) => b.pct - a.pct || b.extra - a.extra)[0];
}

export function wardrobeWorkBody(w, deps) {
  const { S, SHOPS, STYLES, CLOTH, CATS, live, h, clothIcon, audio, save, navigateButtonGrid } = deps;
  const shops = Object.values(SHOPS).filter(shop => shop.id !== 'bakery' || live.project().done);
  const list = h('div', { class: 'work-list', onkeydown: navigateButtonGrid });
  const heading = h('div', { class: 'work-heading', role: 'status' });
  const body = h('div', { class: 'workp work-presets' }, heading, list);
  const same = (a, b) => CATS.every(c => a?.[c.id] === b[c.id]);
  const valueText = v => `风格 +${v.pct}%${v.extra ? ` · 套装增收 +${v.extra}%` : ''}`;
  const lookIcons = outfit => {
    const pieces = CATS.map(c => CLOTH[outfit[c.id]]).filter(it => it && it.acc !== 'none' && it.back !== 'none');
    const label = pieces.map(it => it.name).join('、');
    return h('span', { class: 'work-fit', role: 'img', title: label, 'aria-label': label },
      pieces.map(it => h('img', { src: clothIcon(it.id), alt: '' })));
  };
  const previewButton = (shop, act, name, value) => {
    const icons = lookIcons(value.outfit);
    const selected = same(S.work[shop.id], value.outfit);
    const label = selected ? '已存入方案' : name;
    const summary = [shop.name, label, valueText(value), icons.title, value.effect?.effect].filter(Boolean).join(' · ');
    return h('button', {
      type: 'button', class: 'work-save', 'data-work-act': act, title: summary, 'aria-label': summary,
      'aria-pressed': String(selected),
      onclick: e => choose(e, shop, value.outfit),
    }, icons, h('span', { class: 'work-option' }, h('b', {}, label), h('span', {}, valueText(value))));
  };
  const matchHint = (shop, outfit, style) => {
    const missing = CATS.filter(c => CLOTH[outfit[c.id]]?.style !== shop.style);
    return h('div', { class: 'work-match' },
      h('b', {}, missing.length ? '这身已是当前推荐' : '五个部位都匹配'),
      h('span', {}, missing.length ? `可收集${style.name}${missing.slice(0, 2).map(c => c.name).join('、')}` : `${style.name}风格加成已满`));
  };
  const row = (shop, options, worn) => {
    const saved = S.work[shop.id];
    const current = outfitValue(shop, options.wearable(saved), deps);
    const best = recommend(shop, worn, options, deps);
    const actual = outfitValue(shop, worn, deps);
    const style = STYLES[shop.style];
    return h('section', { class: 'work-row' + (saved ? ' on' : ''), 'data-work-shop': shop.id },
      h('div', { class: 'work-top' }, h('b', {}, shop.name),
        h('span', { class: 'tag', style: { '--c': style.color } }, style.name),
        saved && lookIcons(current.outfit),
        h('span', { class: 'work-applied' }, `${saved ? '已存' : '随身'} · ${valueText(current)}`),
        saved && h('button', { type: 'button', class: 'work-clear', 'data-work-act': 'clear', onclick: e => choose(e, shop, null) }, '取消预设')),
      h('div', { class: 'work-btns' },
        previewButton(shop, 'worn', '存入这身', actual),
        same(worn, best.outfit) ? matchHint(shop, worn, style) : previewButton(shop, 'best', '采用推荐', best)));
  };
  const render = message => {
    const options = wardrobeOptions(deps);
    const worn = options.wearable(w.preview);
    const count = shops.filter(sh => S.work[sh.id]).length;
    const top = list.scrollTop;
    const temporary = Object.keys(w.preview).some(k => worn[k] !== w.preview[k]);
    const note = temporary ? '方案只保存已拥有的衣服。未购单品会换回你身上的衣服。'
      : '开店自动换装，打烊后换回。推荐优先匹配风格，同分优先增收套装。';
    heading.replaceChildren(h('h2', {}, `上班方案 · ${count}/${shops.length}`), h('p', {}, message || note));
    list.replaceChildren(...shops.map(shop => row(shop, options, worn)));
    list.scrollTop = top;
  };
  const choose = (e, shop, outfit) => {
    if (!w.canEditOutfit() || !w.workModal?.box?.contains(body) || !body.contains(e.currentTarget)) return;
    if (outfit && same(S.work[shop.id], outfit)) return;
    const act = e.currentTarget.dataset.workAct;
    S.work[shop.id] = outfit;
    save();
    audio.sfx(outfit ? 'equip' : 'tab');
    render(outfit ? `${shop.name}已保存穿搭，开店时自动换上。` : `${shop.name}将沿用日常穿搭。`);
    const selected = list.querySelector(`[data-work-shop="${shop.id}"]`);
    const next = selected.querySelector(`[data-work-act="${act}"]`) || selected.querySelector('button');
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest' });
  };
  render();
  return body;
}
