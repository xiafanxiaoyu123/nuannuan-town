// 剧场只保留当前一张结算卡上的选布。交付须由玩家亲自选择回应，再由 requests.js 复核和结算。
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { fabricClothsFor, reqChoices } from '../core/requests.js';
import { clothThumb, clothName, clothNote } from '../ui/components/request-fabric.js';
import { navigateButtonGrid } from '../ui/components/actions.js';

export function requestConfirmation(request, confirm) {
  const fabric = request.def.type === 'fabric';
  const pool = fabric ? fabricClothsFor(request.def) : [];
  let selected = null;
  const options = Object.values(reqChoices(request.id)).map(choice => h('button', {
    type: 'button', class: 'gal-deliver', 'data-gal-act': 'confirm-turnin', 'data-req-choice': choice.id,
    disabled: fabric, onclick: event => {
      event.stopPropagation();
      if (fabric && !selected) return;
      confirm(event, choice.id, selected);
    },
  }, h('b', {}, choice.label), h('small', {}, '确认交付委托 · ' + choice.title)));
  const clothPicker = () => {
    const note = h('p', { 'aria-live': 'polite' }, `选一块布再回应，${pool.length} 块符合要求。每块只能交付一次。`);
    const choices = pool.map((cloth, i) => h('button', {
      type: 'button', class: 'gal-cloth', 'data-gal-cloth': cloth.id || i, 'aria-pressed': 'false',
      onclick: event => {
        if (!event.currentTarget.isConnected) return;
        selected = cloth;
        audio.sfx('tab');
        choices.forEach(item => item.setAttribute('aria-pressed', String(item === event.currentTarget)));
        options.forEach(button => { button.disabled = false; });
        note.textContent = `已选第 ${i + 1} 块「${clothName(cloth)}」，选一句回应交付。`;
        event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      },
    }, clothThumb(cloth), h('span', {}, h('b', {}, `${i + 1} · ${clothName(cloth)}`), h('small', {}, clothNote(cloth)))));
    return h('div', { class: 'gal-fabric' }, note,
      h('div', { class: 'gal-fabric-strip', onkeydown: navigateButtonGrid }, choices));
  };
  const invitation = !request.st.done ? '选一句回应交付，决定先画哪张门前草图。'
    : request.st.done === 1 ? '选一句回应交付，这次能收齐两张草图。' : '选一句回应交付，留在委托手记里。';
  return h('section', { class: 'gal-handover', 'aria-label': '选择交付回应' },
    fabric ? clothPicker() : h('p', {}, invitation),
    h('div', { class: 'gal-replies', onkeydown: navigateButtonGrid }, options));
}
