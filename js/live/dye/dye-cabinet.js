// 布料柜的容量与结算同源。询问只发生在进入玩法前，已开始的联机同步不能被弹窗挡住。
import { h } from '../../core/util.js';
import { patternMode } from '../../shared/dye.js';
import { dyeReplacements } from '../../shared/dye-settlement.js';
import { clothTitle } from '../../games/dye/dye-art.js';

function clothLabel(list, cloth) {
  const name = clothTitle(cloth);
  const caption = name.length > 18 ? name.slice(0, 17) + '…' : name;
  return '第' + (list.indexOf(cloth) + 1) + '块「' + caption + '」';
}

export function localClothSlots(mode, pattern) {
  if (mode !== 'pattern') return 1;
  return patternMode(pattern).reward ? 2 : 0;
}

export function cabinetNotice(dye) {
  const [next, copy] = dyeReplacements(dye, 2);
  if (!next) return null;
  const name = clothLabel(dye.clothsList, next.cloth);
  const tip = next.slot === 1 ? '新作品入柜会先替换' + (next.cloth.observed ? '观摩样布' : '最早的作品')
    : '还剩一格，印花达标另存副本时可能替换';
  return h('p', { class: 'fine', 'data-cabinet-notice': '', role: 'status' },
    tip + name + '。' + (copy ? '印花另存副本还可能替换' + clothLabel(dye.clothsList, copy.cloth) + '。' : '') + '想留图请先打开作品，选择「保存图片」。');
}

function sameRecords(before, after) {
  return before.length === after.length && before.every(({ cloth, key, slot }, i) =>
    after[i].cloth === cloth && after[i].slot === slot && key === clothTitle(cloth));
}

export function cabinetActions(ui, current) {
  let asking = false;

  async function allow(slots = 1, action = '继续开局') {
    const dye = current();
    if (!dye || asking) return false;
    const affected = dyeReplacements(dye, slots).map(row => ({ ...row, key: clothTitle(row.cloth) }));
    if (!affected.length) return true;
    const labels = affected.map(({ cloth, slot }) => {
      const reason = slot === 1 ? '新作品入柜将替换' : '印花达标另存副本时还可能替换';
      return reason + clothLabel(dye.clothsList, cloth) + '。';
    });
    asking = true;
    try {
      const title = affected[0].slot === 1 ? '布料柜已满' : '布料柜还剩一格';
      const yes = await ui.confirm(title, labels.join('') + '想留图可先回布料柜保存图片。', action, { focusCancel: true });
      if (!yes || !current()) return false;
      if (sameRecords(affected, dyeReplacements(current(), slots))) return true;
      ui.toast('柜中的作品有变化，请重新核对。');
      return false;
    } finally { asking = false; }
  }

  async function remove(cloth, panel) {
    if (asking || !current()?.clothsList.includes(cloth) || !panel || panel.veil._closed) return false;
    const title = clothTitle(cloth);
    asking = true;
    try {
      const yes = await ui.confirm('移出这块布料？',
        '「' + title + '」将从布料柜移除，无法撤销。想留图可以先选「保存图片」。', '确认移出', { focusCancel: true });
      const dye = current();
      if (!yes || !dye || panel.veil._closed) return false;
      const index = dye.clothsList.indexOf(cloth);
      if (index < 0 || clothTitle(cloth) !== title) {
        ui.toast('这块布料有变化，请回到布料柜重新选择。');
        return false;
      }
      dye.clothsList.splice(index, 1);
      dye.cloths = dye.clothsList.length;
      return true;
    } finally { asking = false; }
  }

  return { allow, remove };
}
