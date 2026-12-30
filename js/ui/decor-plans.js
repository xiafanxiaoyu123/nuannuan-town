import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { S, bus } from '../core/state.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { decorPlanMap, layoutChangeSummary } from './decor-plan-map.js';
import { layoutBeauty } from './decor-beauty.js';

function comparePlans(decor, plan, result, slot, apply) {
  const before = decor.snapshot(), label = decor.cfg.freeBuild ? '构件与家具' : '家具';
  const figure = (layout, title) => h('figure', {},
    h('figcaption', {}, title), decorPlanMap(layout, decor.lot, { label: title }));
  return h('section', { class: 'decor-plan-preview' },
    h('div', { class: 'decor-plan-compare' }, figure(before, '目前布置'), figure(plan, '方案预览')),
    h('div', { class: 'decor-plan-preview-copy' },
      h('b', {}, '应用「' + plan.name + '」'),
      h('p', {}, layoutChangeSummary(before, plan)),
      result.ok && h('p', { 'data-plan-beauty': '' }, layoutBeauty(S, decor.pk, plan.placed).lines.join('\n')),
      h('p', {}, `${label} ${result.furnitureCount} 件 · 缺少 ${result.missingCount} 件 · 铺地费用 ${fmt(result.cost)} 噗灵`),
      h('p', { class: 'decor-plan-status ' + (result.ok ? 'is-ok' : 'is-err'), role: 'status' },
        result.ok ? '已有家具足够。装修完成前可以撤销。' : result.error)),
    h('button', { type: 'button', class: 'btn', 'data-plan-apply': slot, disabled: !result.ok, onclick: click(apply) }, '应用方案'));
}

// 各区域自己的三个方案槽。点击后的确认不得作用到另一个存档，或覆盖刚换过的方案。
export function decorPlansPanel(ui, decor) {
  if (!decor?.active || decor.town?.zone !== decor.cfg?.key) return ui.toast('请先在自己的小屋、后院或工坊岛开启装修');
  if (decor.pendingMove || decor.furnitureDrag?.active) return ui.toast('请先放下手中的摆件，或撤销移动');
  decor.finishStroke();
  let selected = -1, modal, closed = false;
  const owner = S, draftNames = new Map();
  const body = h('div', { class: 'decor-plans' });
  const valid = (node, slot, plan) => !closed && S === owner && decor.active && decor.town.zone === decor.cfg.key &&
    body.isConnected && body.contains(node) && decor.layoutSlots()[slot] === plan;
  const status = (result) => { if (!result.ok) ui.toast(result.error, { kind: 'warn' }); return result.ok; };
  const render = (focusSel = null) => {
    const scroller = body.parentElement || body;
    const prevScroll = scroller.scrollTop;
    const autoFocusSel = focusSel;
    const slots = decor.layoutSlots();
    const savedCount = slots.filter(Boolean).length;
    const zoneLabel = decor.cfg.key === 'house' ? '小屋' : decor.cfg.freeBuild ? '海风工坊岛' : '后院';
    const grid = h('div', { class: 'decor-plans-grid' });
    body.replaceChildren(
      h('div', { class: 'decor-plans-head bento-stat-bar' },
        h('h2', {}, zoneLabel + '的装修方案'),
        h('span', { class: 'decor-plans-count' }, `已存蓝图 ${savedCount} / 3`)),
      h('p', { class: 'decor-plans-desc' }, '可用本区域和仓库里的摆件。多余的会收回，缺件不会自动购买。' + (decor.cfg.key === 'home' ? '有作物的田要留在原处。' : '')),
      grid);
    for (let slot = 0; slot < 3; slot++) {
      const plan = slots[slot];
      const isSel = selected === slot;
      const currentName = draftNames.has(slot) ? draftNames.get(slot) : (plan?.name || '方案 ' + (slot + 1));
      const input = h('input', {
        type: 'text',
        class: 'decor-plan-input',
        maxLength: 20,
        value: currentName,
        'data-plan-input': slot,
        'aria-label': '方案 ' + (slot + 1) + ' 名称',
        oninput: () => draftNames.set(slot, input.value),
        onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); card.querySelector(`[data-plan-save="${slot}"]`)?.click(); } },
      });
      const store = async () => {
        if (!valid(input, slot, plan)) return;
        if (plan && !(await ui.confirm('覆盖这套方案？', '将用当前布局替换「' + plan.name + '」。场景和家具库存保持原样。', '覆盖方案'))) return;
        if (!valid(input, slot, plan) || !status(decor.saveLayout(slot, input.value))) return;
        draftNames.delete(slot);
        selected = slot;
        render(`[data-plan-save="${slot}"]`);
        ui.toast('当前布局已保存');
      };
      const preview = () => {
        if (!valid(input, slot, plan)) return;
        selected = isSel ? -1 : slot;
        render(`[data-plan-preview="${slot}"]`);
        body.querySelector('.decor-plan-preview')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      };
      const remove = async () => {
        if (!valid(input, slot, plan) || !(await ui.confirm('删除方案', '只删除「' + plan.name + '」这套方案，场景和家具库存保持原样。', '删除方案'))) return;
        if (!valid(input, slot, plan) || !decor.deleteLayout(slot)) return;
        draftNames.delete(slot);
        if (selected === slot) selected = -1;
        render(`[data-plan-save="${slot}"]`);
      };
      const actRow = h('div', { class: 'decor-plan-actions', onkeydown: event => navigateButtonGrid(event) },
        h('button', { type: 'button', class: 'btn sm', 'data-plan-save': slot, onclick: click(store) }, plan ? '覆盖' : '保存当前'),
        h('button', { type: 'button', class: 'btn alt sm', disabled: !plan, 'data-plan-preview': slot, 'aria-pressed': String(isSel), onclick: click(preview, 'tab') }, isSel ? '收起' : '预览'),
        h('button', { type: 'button', class: 'btn alt sm', disabled: !plan, 'data-plan-delete': slot, onclick: click(remove) }, '删除'));
      const card = h('section', {
        class: `decor-plan-card bento-row-card${isSel ? ' is-selected' : ''}`,
        'data-plan-slot': slot,
      },
        h('div', { class: 'decor-plan-meta' },
          h('span', { class: 'decor-plan-tag' }, `蓝图槽 0${slot + 1}`),
          h('span', { class: `decor-plan-state${plan ? ' is-saved' : ''}` }, plan ? '已存档' : '空槽位')),
        input,
        h('p', { class: 'decor-plan-summary' }, plan ? plan.placed.length + ' 件家具 · ' + Object.keys(plan.floor).length + ' 格地板' + (decor.cfg.key === 'house' ? ' · ' + (plan.walls?.length || 0) + ' 段隔断' : '') : '尚未保存'),
        actRow);
      grid.append(card);
    }
    if (selected >= 0 && slots[selected]) {
      const slot = selected, plan = slots[slot];
      const apply = event => {
        if (slot !== selected || !valid(event.currentTarget, slot, plan) || !status(decor.applyLayout(slot))) return;
        modal.close(true);
        ui.toast('已应用方案，需要恢复时点「撤销」');
      };
      body.append(comparePlans(decor, plan, decor.previewLayout(slot), slot, apply));
    }
    scroller.scrollTop = prevScroll;
    if (autoFocusSel) body.querySelector(autoFocusSel)?.focus?.({ preventScroll: true });
  };
  render();
  const offState = bus.on('stateReplaced', () => { if (owner !== S) modal?.close(true); });
  const offZone = bus.on('zoneChanged', () => { if (decor.town.zone !== decor.cfg.key) modal?.close(true); });
  const offDecor = bus.on('decorMode', (on) => { if (!on) modal?.close(true); });
  modal = ui.modal(body, {
    ribbon: '装修方案',
    cls: 'decor-plans-modal',
    onClose: () => { closed = true; offState?.(); offZone?.(); offDecor?.(); },
    onEscape: () => {
      if (document.activeElement?.dataset?.planInput !== undefined) {
        const slot = Number(document.activeElement.dataset.planInput);
        const savedName = decor.layoutSlots()[slot]?.name || '方案 ' + (slot + 1);
        audio.sfx('tab');
        if (document.activeElement.value !== savedName) {
          document.activeElement.value = savedName;
          draftNames.delete(slot);
          return true;
        }
        body.querySelector(`[data-plan-save="${slot}"]`)?.focus({ preventScroll: true });
        return true;
      }
      if (selected >= 0) {
        const prev = selected;
        selected = -1;
        audio.sfx('tab');
        render(`[data-plan-preview="${prev}"]:not([disabled]), [data-plan-save="${prev}"]`);
        return true;
      }
      return false;
    },
  });
  return modal;
}
