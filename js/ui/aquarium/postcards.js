import { h } from '../../core/util.js';
import { app } from '../../core/app.js';
import { S, visitLocked } from '../../core/state.js';
import { fishIco, npcIco } from '../../core/icons.js';
import { giveCatch, keepCatch } from '../../core/aquarium-actions.js';
import { NPCS } from '../../shared/residents.js';
import { FISH } from '../../shared/fish-catalog.js';
import { canSendFish, keptFish, fishRecipient } from '../../shared/aquarium.js';
import { inSharedRoom } from '../../live/photo-local-gallery.js';
import { guideToPerson } from '../../live/story-meetups.js';
import { holdResidentForReading } from '../../world/town/residents.js';
import { svg } from '../components/svg.js';

const replies = {
  man:'它隔着玻璃，追了一早上我案板上滚动的面团。明天的第一炉，就捏成它摆尾的样子吧。',
  he:'我把睡莲挪开了一点，正好给它留下一条看月亮的小路。等花开了，我们一起来数数倒影。',
  xu:'尾巴绕了个弯，我终于想好那条裙子的下摆该怎么裁了。收下这张纸样的第一笔吧。',
  shi:'今天在码头坐了很久，回到家还听得见水声。谢谢你，这一回，等我回家的也是条鱼。',
  nuo:'我描了它的轮廓，贴在剪报本的第一页。旁边那一小格，留给我们下回在海边的合照！',
  qi:'一圈涟漪，一行短句。我试着把它转身时漏下的那点月色，唱进了最后一个音。'
};
const caption = fish => FISH.find(f=>f.id===fish.fishId)?.name+' · '+fish.lengthCm+' cm';

function postcard(person, gift) {
  return h('article',{class:'aq-letter','data-aq-letter':person.id},
    h('div',{class:'aq-letter-head'},h('img',{src:npcIco(person.id),alt:''}),h('strong',{},person.name+'的鱼笺'),
      h('img',{src:fishIco(gift.fishId),alt:''})),
    h('p',{},replies[person.id]),h('footer',{},'收到你的 '+caption(gift)));
}

export async function offerFish(game, person, expected) {
  const { ui,town } = game;
  const source = S;
  const eligible = () => source===S && app.view===town && game.town===town && !game.busy && !ui.modals &&
    !visitLocked() && !inSharedRoom() && !town.photoOn && !town.decor?.active;
  if (!eligible() || !person?.def || expected?.mode!=='gift' || expected!==keptFish(source)) return;
  if (!fishRecipient(source,person.def.id)) return;
  const release = holdResidentForReading(town,person,()=>source===S && !game.busy);
  try {
    const ok = await ui.confirm('把这条鱼送给'+person.def.name+'？',
      caption(expected)+'。送出后腾空保留位，收到一张专属鱼笺。图鉴和保存的布景都还在。','送出',{focusCancel:true});
    if (!ok || !eligible()) return;
    const error = giveCatch(source,expected,town,person);
    if (error) return ui.toast(error,{kind:'warn'});
    const card = postcard(person.def,source.live.aquarium.prints[person.def.id]);
    const close = h('button',{class:'btn',type:'button',onclick:()=>dialog.close()},'收进水馆观察册');
    const dialog = ui.modal(h('div',{class:'aq-received'},card,close),{ribbon:'来自街坊的回信',cls:'aq-reply'});
    close.focus({preventScroll:true});
  } finally {
    release?.();
  }
}

export function keeperPanel(state, action) {
  const holder = h('div',{class:'aq-keeper'});
  function refresh() {
    const fish = keptFish(state.source);
    if (!fish) {
      holder.replaceChildren(h('small',{},'钓场里留下的鱼，可以带回家或当面送给街坊。'));
      return;
    }
    const next = fish.mode==='home' ? 'gift' : 'home';
    const hint = fish.mode==='gift' ? '在观察册选街坊，见面送鱼。' :
      state.entry.fish.length ? '家中优先展示已保存的水景。' : '正在家中大水缸展示。';
    const switchMode = action(state,'transfer',next==='gift'?'改送街坊':'改带回家',()=>{
      if (!keepCatch(state.source,fish,fish,next)) {
        state.say('保留鱼已变化或保存失败，请重试。');
        return;
      }
      refresh();
      holder.querySelector('button')?.focus({preventScroll:true});
    },next==='gift'?'改送街坊':'改带回家');
    switchMode.disabled = next==='gift' && !canSendFish(state.source);
    if (switchMode.disabled) switchMode.textContent='鱼笺已集齐';
    holder.replaceChildren(h('span',{},h('strong',{},'保留 · '+caption(fish)),h('small',{},hint)),switchMode);
  }
  refresh();
  return holder;
}

export function residentLetters(state, action) {
  const prints = state.entry.prints || {};
  const gift = keptFish(state.source)?.mode==='gift';
  const count = Object.keys(prints).length;
  const section = h('section',{class:'aq-letters'},
    h('h3',{class:'aq-section'},svg('mail'),'街坊鱼笺 '+count+' / '+NPCS.length));
  if (count<NPCS.length) {
    const lead = gift ? '选一位街坊离馆去找人，见面后亲手送鱼。' : '在钓场留鱼送礼，或在「布景」改送街坊。每人会写一封回信。';
    section.append(h('p',{},lead));
    const list = h('div',{class:'aq-recipients'});
    for (const n of NPCS.filter(p=>!prints[p.id])) {
      const btn = action(state,'meet-'+n.id,'离馆去找'+n.name,()=>{
        state.leave(game=>guideToPerson(game,n));
      },h('img',{src:npcIco(n.id),alt:''}),n.name,gift && svg('play'));
      btn.disabled=!gift;
      list.append(btn);
    }
    section.append(list);
  }
  NPCS.filter(n=>prints[n.id]).forEach(n=>section.append(postcard(n,prints[n.id])));
  return section;
}
