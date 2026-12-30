import { S, save } from '../../core/state.js';
import { audio } from '../../core/audio.js';
import { scratch } from '../../core/kernel.js';
import { expandParkZone, parkExpansionQuote, rideOf } from '../../shared/seaside-park.js';
import { ui } from '../../ui/ui.js';

function explain(message) {
  ui.toast(message, { dedupeKey: 'park-expand' });
  audio.sfx('error');
}

// 总控和建造页共用报价，旧按钮不能把第二次点击带到下一期。
export function expansionAction(view, next, render) {
  const source = S;
  return async event => {
    const button = event.currentTarget;
    const current = () => !view.dead && source === S && button.isConnected && !button.closest('.veil.out');
    if (!current() || button.hasAttribute('aria-busy')) return;
    const offer = parkExpansionQuote(S);
    if (!offer.ok) return explain(offer.message);
    if (offer.zone !== next?.zone) return explain('扩建进度已更新，请重新查看园区。');
    const rides = offer.unlocked.map(id => rideOf(id).name).join('、');
    button.setAttribute('aria-busy', 'true');
    const yes = await ui.confirm('扩建「' + offer.name + '」？',
      '岛上设施有' + rides + '。花费 ' + offer.cost + ' 噗灵，扩建后剩余 ' + offer.coins + ' 噗灵。',
      '确认扩建', { focusCancel: true });
    button.removeAttribute('aria-busy');
    if (!yes || !current()) return;
    const latest = parkExpansionQuote(S);
    if (!latest.ok || latest.zone !== offer.zone || latest.coins !== offer.coins) {
      return explain('余额或扩建进度有变化，本次没有扣款。请重新确认。');
    }
    const result = expandParkZone(S);
    if (!result.ok) return explain(result.message);
    save();
    audio.sfx('fanfare');
    view.life.fx.burst(scratch.v3(0, 0, 6, -12), 'willow');
    ui.toast('已扩建「' + result.name + '」！去玩' + rides + '吧。', { kind: 'live-reward', life: 4200 });
    view.refreshHub();
    render();
  };
}
