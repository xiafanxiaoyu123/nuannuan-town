// 搭配赛四页共用同一件参赛作品与评审快照。动作与页面生命周期在 style-contest-panel 处理。
import { contestAlbum, contestReference, contestRestrictionCheck, contestStage, contestVerdict } from '../shared/style-contest.js';
import { contestChecks } from '../shared/style-contest-plan.js';

const change = delta => delta === 0 ? '同分' : delta > 0 ? '+' + delta : String(delta);
const shortName = item => item?.name.split('·').at(-1) || '未佩戴';

export function fittingPage(ctx) {
  const { deps, plan, slot, button, use, tryStore, choose, undo, apply, original, changed } = ctx;
  const { h, STYLES, S, clothIcon, fmt } = deps;
  const { slots, base, setBonus, cloakBonus, raw, best, idea, next, choices } = plan;
  const current = slots.find(row => row.cat === slot);
  const candidates = choices.filter(row => row.item.cat === slot);
  const candidate = row => {
    const { item, delta, setDelta, challenge, score } = row;
    const tag = [item.style && STYLES[item.style]?.name, setDelta && '同套' + change(setDelta), challenge && '符合挑战'].filter(Boolean);
    return button('pick', [
      h('img', { src: clothIcon(item.id), alt: '' }),
      h('span', {}, h('b', {}, item.name), h('small', {}, tag.join(' · ') || '试试简约搭配')),
      h('strong', {}, change(delta), h('small', {}, `${score.pts} 分`)),
    ], () => use(row.outfit), { value: item.id, cls: 'contest-pick' });
  };
  const tip = best || idea;
  const lead = !tip ? null : tip === best ? '衣橱推荐' : `小屋试穿 · ${fmt(tip.item.price)} 噗灵`;
  const action = !tip ? null : tip === best ? '试一试' : '去试穿';
  const subtitle = !tip || tip === best ? '' : tip.item.price > S.coins ? ` · 差 ${fmt(tip.item.price - S.coins)} 噗灵` : ' · 未购买';
  const info = next ? `距 ${next.rank} 差 ${next.need} 分` : '已达最高评级';
  return h('div', { class: 'contest-fitting' },
    h('div', { class: 'contest-slots', 'aria-label': '选择换装部位' },
      slots.map(row => button('slot', [
        row.points ? h('img', { src: clothIcon(row.item.id), alt: '' }) : h('i', {}, '＋'),
        h('span', {}, row.name, h('b', {}, ' ' + row.points)),
      ], () => choose(row.cat), { cls: 'contest-piece', value: row.cat, pressed: row.cat === slot, title: row.item?.name || row.name }))),
    h('div', { class: 'contest-ledger' },
      h('span', {}, `单品 ${base} · 同套 +${setBonus} · 大喵 +${cloakBonus}${raw > 120 ? ' · 上限 120' : ''}`), h('b', {}, info)),
    changed && h('div', { class: 'contest-edit' }, h('b', {}, '领奖不换装'), button('undo', '撤回', undo), button('wear', '穿上并保存', apply, { cls: 'green' })),
    tip && h('div', { class: 'contest-suggest' },
      h('img', { src: clothIcon(tip.item.id), alt: '' }),
      h('span', {}, h('b', {}, `${shortName(tip.item)} · ${tip.score.pts} 分 ${tip.score.rank}`), h('small', {}, lead + subtitle)),
      button('suggest', action, () => tip === best ? use(tip.outfit) : tryStore(tip.item), { cls: 'green' })),
    h('div', { class: 'contest-item-heading' },
      h('b', {}, `换${current.name} · ${shortName(current.item)}`),
      h('small', {}, `${candidates.length} 件可换`)),
    candidates.length ? h('div', { class: 'contest-choices' }, candidates.map(candidate))
      : h('p', {}, '这一栏没有别的服饰。试试其他部位，或用这身挑战节拍走台。'),
    h('p', { class: 'contest-rule' }, '主推每件 20 分，次选 13 分，其他 7 分。三件同套加 10 分，五件同套加 18 分。大喵基础斗篷加 6 分，其他斗篷加 12 分。'),
    original && button('original', '穿回赛前搭配', original));
}

export function criteriaPage({ deps, plan, button, use }) {
  const { S, h } = deps;
  const { outfit, challenge } = plan;
  const checks = contestChecks(S, outfit);
  const verdict = contestVerdict(S, outfit);
  const restriction = contestRestrictionCheck(S, outfit);
  const ref = contestReference(S);
  const condition = row => h('div', { class: 'contest-cond' + (row.ok ? ' ok' : ''), 'data-contest-condition': row.id,
    'data-contest-condition-ok': String(row.ok) },
    h('b', {}, (row.ok ? '已达到 · ' : '试试看 · ') + row.name), h('p', {}, row.hint));
  const dimension = row => h('div', { class: 'contest-dim', 'data-contest-dimension': row.id, 'data-contest-dimension-value': row.value },
    h('b', {}, row.name),
    h('span', { class: 'contest-dim-bar' }, h('i', { style: { width: Math.round(row.value / row.max * 100) + '%' } })),
    h('span', {}, row.value + '/' + row.max));
  const feedback = h('p', { class: 'contest-feedback', 'aria-live': 'polite' });
  const reply = row => {
    const answer = h('small', { 'aria-live': 'polite' }, row.summary);
    return h('div', { class: 'contest-resident', 'data-contest-resident': row.npc },
      h('span', {}, h('b', {}, row.name + ' · ' + row.want), answer),
      button('reply', row.met ? '听夸奖' : '问建议', () => {
        answer.textContent = row.reply;
        answer.scrollIntoView({ block: 'nearest' });
      }, { value: row.npc }));
  };
  return h('div', { class: 'contest-facts' },
    h('section', { class: 'contest-block', 'data-contest-conditions': '', 'data-contest-conditions-line': checks.line },
      h('h3', {}, checks.line), h('p', {}, plan.theme.desc), checks.conditions.map(condition)),
    h('section', { class: 'contest-block', 'data-contest-restriction': restriction.kind, 'data-contest-restriction-ok': String(restriction.ok) },
      h('h3', {}, '自选 · ' + restriction.label), h('p', {}, restriction.note),
      h('div', { class: 'contest-row' },
        button('check-restriction', restriction.ok ? '已满足 · 复核' : '检验挑战', () => {
          feedback.textContent = contestRestrictionCheck(S, outfit).line;
          feedback.scrollIntoView({ block: 'nearest' });
        }),
        challenge && button('swap', '试换' + shortName(challenge.item), () => use(challenge.outfit), { cls: 'green' })),
      feedback),
    h('section', { class: 'contest-block', 'data-contest-reference': ref.themeId },
      h('h3', {}, '同主题参考作品'), h('p', {}, ref.note),
      button('try-reference', `试穿参考 · ${ref.rank} 级 ${ref.pts} 分`, () => use(ref.outfit), { cls: 'green' })),
    h('section', { class: 'contest-block', 'data-contest-residents': checks.themeId },
      h('h3', {}, '今天谁来看走台'), checks.requests.map(reply), h('small', {}, checks.requestNote)),
    h('section', { class: 'contest-block', 'data-contest-dimensions': '' },
      h('h3', {}, '细节亮点'), checks.dims.dimensions.map(dimension), h('small', {}, checks.dims.note)),
    h('section', { class: 'contest-block', 'data-contest-verdict': verdict.rank },
      h('h3', {}, verdict.headline),
      h('ul', { class: 'contest-verdict-lines' }, verdict.lines.map(line => h('li', {}, line)))));
}

export function runwayPage({ deps, plan, button, start, runner, activate, toPage }) {
  const { S, h } = deps;
  const stage = contestStage(S, plan.outfit);
  const result = runner.result;
  return h('section', { class: 'contest-performance', 'data-contest-stage': stage.themeId },
    runner.running ? runner.live(activate) : h('div', { class: 'contest-run' },
      h('div', {}, h('b', {}, result ? `掌声 ${result.applause} · 踩中 ${result.hits}/3` : '亮相 · 旋身 · 定格'),
        h('p', {}, result ? `正中 ${result.perfect} 次，最佳演出已记入本次主题册。` : '每拍按一次。指针滑进绿色时点按，越接近金色中心，掌声越响。')),
      button('walk', result ? '再走一场' : '开始走台', start, { cls: 'green' })),
    h('div', { class: 'contest-card', 'data-contest-card': stage.card.rank, style: { background: stage.backdrop } },
      h('b', {}, stage.card.line), h('small', {}, stage.note + '掌声与奖金分开记录。')),
    !runner.running && button('to-album', '去作品册留念', () => toPage('album')));
}

export function albumPage({ deps, plan, button, entries, saved, store, use, openAlbum, readBook }) {
  const { S, h, clothIcon, CLOTH, ALBUM_LIMIT } = deps;
  const album = contestAlbum(S);
  const item = CLOTH[plan.outfit.dress];
  const full = entries.length >= ALBUM_LIMIT;
  const card = (entry, index) => button('recall', [
    h('img', { src: clothIcon(entry.outfit.dress), alt: '' }),
    h('span', {}, h('b', {}, entry.name), h('small', {}, '试穿这套 ›')),
  ], () => use(entry.outfit), { value: index, cls: 'contest-keep' });
  return h('div', { class: 'contest-album' },
    h('div', { class: 'contest-row' },
      button('keep', saved ? '已存入穿搭册' : full ? '穿搭册已满' : '收藏这套穿搭', store, { cls: 'green', disabled: saved || full }),
      button('album', `管理穿搭册 ${entries.length}/${ALBUM_LIMIT}`, openAlbum),
      item?.set && readBook && button('book', '套装图鉴', () => readBook(item.set))),
    h('p', {}, '穿搭册保存五个部位的搭配，重新进镇后也可以试穿。'),
    entries.length > 0 && h('div', { class: 'contest-keeps' }, entries.map(card)),
    h('h3', {}, album.line),
    album.rows.map(row => h('div', { class: 'contest-result' + (row.lit ? ' lit' : '') },
      h('b', {}, row.title), h('span', {}, row.plays ? `${row.best} 分 · ${row.plays} 场` : '尚未登台',
        row.card?.applause != null && h('small', {}, `掌声 ${row.card.applause} · 踩中 ${row.card.hits}/3`)),
      row.card && button('replay', '试穿最佳', () => use(row.card.outfit), { value: row.id }))),
    h('small', {}, album.note));
}
