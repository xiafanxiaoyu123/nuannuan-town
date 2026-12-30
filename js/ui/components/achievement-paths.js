import { SHOPS } from '../../shared/shops.js';
import { completedShifts } from '../../shared/shift-progress.js';
import { streetProgress } from '../../shared/resident-corners.js';
import { svg } from './svg.js';
import { h } from '../../core/util.js';

export const honorSections = [
  ['all','全部'],['work','营业'],['farm','田园'],['home','家园'],
  ['bond','街坊'],['outing','漫游'],['dye','染坊'],['secret','秘密'],
];

const groups = {
  work:{ plays:'latte', shops_played:'door', shops_star3:'crown', star3:'star', shopmax:'shelf', earned:'coin',
    duo_relay:'link', stages:'plan', furthest_stage:'flame', endless_best:'bolt' },
  farm:{ harvested:'sprout', watered:'drop', trees:'sprout', fruits:'candy', recipes_made:'chef', weeks_framed:'calendar' },
  home:{ wardrobe:'hanger', egg_set:'ribbon', placed:'hammer', beauty:'heart', house:'home', yard:'compass' },
  bond:{ met:'chatHeart', friends:'users', reqs:'gift', req_people:'user', post_sent:'mail', post_chapters:'book', windows_built:'brush' },
  outing:{ quest:'compass', band_echo:'music', band_scores:'book', photos:'camera', park_rides:'ticket', jump_cards:'sprout' },
  dye:{ dye_plays:'palette', dye_wins:'crown', dye_best:'brush', dye_cats:'paw', dye_cloths:'hanger', dye_comebacks:'flame', dye_clean_rounds:'sparkles', dye_defense_streak:'strike' },
  secret:{ egg_fan:'chatHeart', egg_night:'star', egg_seven:'drop', egg_like:'ribbon', egg_peek:'eyeOff' },
};
const symbols = new Map(Object.entries(groups).flatMap(([section,items])=>
  Object.entries(items).map(([stat,icon])=>[stat,{section,icon}])));

export function medalSymbol(a) {
  return symbols.get(a.stat) || {section:'outing',icon:'trophy'};
}

export function medalIcon(a, state=2) {
  const { icon }=medalSymbol(a);
  return h('i', {class:'honor-medal '+a.tone+(state?'':' locked'),'aria-hidden':'true'},
    h('i',{}),h('b',{},svg(!state && a.hidden ? 'lock' : icon)));
}

function shopToVisit(state,key) {
  const ids=Object.keys(SHOPS);
  const first=fn=>ids.find(id=>fn(id,state.shops[id] || {}));
  if (key==='shops_star3' || key==='star3') return first(id=>!state.stats['star3_'+id]);
  if (key==='furthest_stage' || key==='shopmax') {
    const field=key==='shopmax'?'lv':'stage';
    return ids.sort((a,b)=>(state.shops[b]?.[field]||0)-(state.shops[a]?.[field]||0))[0];
  }
  return first(id => !completedShifts(state, id)) || ids[0];
}

// 只跳转到界面或可手动出发的地图，不能从成就册远程结算、付款或开局。
export function medalNextStep(a,state,ui) {
  const key=a.stat, { section }=medalSymbol(a);
  const go=(label,open)=>({label,open});
  const map=(label,page,id)=>go(label,()=>ui.townAtlas(page,id));
  if (a.hidden) return null;
  if (key==='weeks_framed') return map('看每日订单','plaza','dailyBoard');
  if (key==='recipes_made') return go('去厨房选菜',()=>ui.game.homesteadUI.openKitchen());
  if (key==='wardrobe' || key==='egg_set') return map('去搭配小屋','shops','boutique');
  if (key==='windows_built') {
    const next=streetProgress(state).homes.find(h=>h.todo);
    if (next) return go('看'+next.kit.name+'的橱窗',()=>ui.cornerPanel(next.id,next.todo));
    return go('接居民委托',()=>ui.reqPanel());
  }
  if (key==='reqs' || key==='req_people') return go('看居民委托',()=>ui.reqPanel());
  if (key==='post_sent' || key==='post_chapters') return go('去花愿邮局',()=>ui.postOffice());
  if (key==='quest') return go('看花灯旅程',()=>ui.journeyPanel());
  if (key==='band_echo') return go('练听音回奏',()=>ui.bandstand('echo'));
  if (key==='band_scores') return go('打开编曲台',()=>ui.bandstand());
  if (key==='photos') return map('找莱拉','east','laila');
  if (key==='jump_cards') return map('去弹弹蘑菇','play','shroom');
  if (key==='park_rides') return map('去海滨乐园','plaza','seaside_park');
  if (section==='dye') return map('去奇想染坊','shops','dye');
  if (section==='farm') return go('看栽培手记',()=>ui.giantCropPanel());
  if (section==='home') return go('看我的家园',()=>ui.homePanel());
  if (section==='bond') return go('找街坊',()=>ui.residentHub());
  const id=shopToVisit(state,key);
  const stop=({bakery:'buildSite',bistro:'shop_bistro'})[id] || id;
  return map('前往'+(id==='bakery'?'面包房':SHOPS[id]?.name || '店铺'),'shops',stop);
}
