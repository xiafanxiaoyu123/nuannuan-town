// 成就只有一个领取状态。列表、展示台、菜单圆点都读同一份实绩。
import { h,fmt } from '../core/util.js';
import { S, bus, getStat, achievementState, achPending, achReward, claimAchievements, wearTownMedal, visitLocked } from '../core/state.js';
import { ACHS } from '../shared/progression.js';
import { wornAchievement } from '../shared/achievement-progress.js';
import { honorSections, medalIcon, medalNextStep, medalSymbol } from './components/achievement-paths.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';
import { audio } from '../core/audio.js';

const progress = a=>Math.min(getStat(a.stat),a.need);
const title = (a,status)=>a.hidden && !status ? '未知的秘密' : a.name;
const available = () => !visitLocked() && !globalThis.__nuannuanDecorTransaction;

// 比例只用于可见、进行中的目标。已达成的奖章保留原顺序，秘密目标不泄露进度。
function achievementRow(a) {
  const status = achievementState(a);
  const value = !status && !a.hidden ? progress(a) : null;
  const priority = status === 1 ? 0 : value !== null ? 1 : status === 2 ? 2 : 3;
  return { a, status, section:medalSymbol(a).section, value, priority, ratio:value === null ? 0 : value / a.need };
}

const byProgress = (left, right) => left.priority - right.priority || right.ratio - left.ratio;

export function refreshAch() {
  this.achBtn?.classList.toggle('has',achPending()>0);
}

export function achPanel(opts={}) {
  const ui=this, source=S;
  const outer=opts.onBack ? opts : ui._pendingModalBack;
  let panel, section=honorSections.some(([id])=>opts.section===id)?opts.section:'all', selected=opts.id;
  const head=h('div',{class:'honor-head'});
  const notice=h('span',{class:'honor-notice',role:'status'},'进行中按完成比例排列');
  const tabs=h('nav',{class:'honor-tabs','aria-label':'成就分类'});
  const list=h('div',{class:'ach-list',role:'group','aria-label':'成就列表，待领取在前，进行中按完成比例排列'});
  const stage=h('section',{class:'honor-stage','aria-live':'polite'});
  const body=h('div',{class:'ach honor',onkeydown:navigateButtonGrid},head,tabs,
    h('div',{class:'honor-shelf'},stage,list));
  const current=()=>source===S && body.isConnected && !panel?.veil._closed;
  const invoke=fn=>click(e=>{
    if (current() && body.contains(e.currentTarget)) fn(e.currentTarget);
  },'tab');
  function collect(ids,button) {
    const r=button.getBoundingClientRect();
    const reward=claimAchievements(ids,source);
    if (reward.error) { ui.toast(reward.error,{kind:'warn'}); return; }
    audio.sfx('coin');
    ui.flyCoins(r.x+r.width/2,r.y,Math.min(12,5+reward.count));
    notice.textContent='+'+fmt(reward.amount)+' 噗灵'+(reward.gifts.length?' · 实物 ×'+reward.gifts.length:'');
    notice.title=reward.gifts.join('、') || '领取成功';
    ui.refreshAch();
    render({id:selected,focus:true});
  }
  function display(a,wearing) {
    if (!wearTownMedal(wearing?'':a.id,source)) return ui.toast('佩戴未保存，请稍后再试。',{kind:'warn'});
    notice.textContent=wearing?'已收回奖章':'头像和门前已佩戴';
    notice.title=wearing?'':a.name;
    render({id:a.id,focus:true});
  }
  function show(a,button) {
    selected=a.id;
    for (const b of list.children) b.setAttribute('aria-pressed',String(b===button));
    const status=achievementState(a);
    const unknown=a.hidden && !status;
    const wearing=wornAchievement(source)?.id===a.id;
    const desc=unknown?'这枚奖章要靠自己发现。到街上走走，和熟悉的居民聊聊天。':a.desc;
    const label=status===1?'待领取':status===2?(wearing?'正在展示':'已领取'):unknown?'未揭晓':fmt(progress(a))+' / '+fmt(a.need);
    const reward=h('span',{class:'honor-prize'},svg('coin'),fmt(achReward(a)));
    const next=!status && medalNextStep(a,source,ui);
    const go=()=>{
      const scroll=list.scrollTop;
      panel.close(true);
      const back=()=>ui.achPanel({...outer,section,id:selected,scroll,focus:true});
      ui.withBack(back,'小镇成就',next.open);
    };
    const action=status===1 ? h('button',{'data-ach-claim':a.id,onclick:invoke(btn=>collect([a.id],btn))},'领取奖励')
      : status===2 ? h('button',{'data-ach-wear':a.id,onclick:invoke(()=>display(a,wearing))},wearing?'收回奖章':'佩戴奖章')
      : next && h('button',{'data-ach-go':a.id,onclick:invoke(go)},next.label,svg('play'));
    if (action && !available()) action.disabled=true;
    stage.dataset.achSpotlight=a.id;
    stage.replaceChildren(
      h('div',{class:'honor-showcase'},medalIcon(a,status),h('div',{},h('b',{},title(a,status)),
        h('div',{class:'honor-values'},h('span',{},label),!unknown && reward))),
      h('div',{class:'honor-info'},h('p',{},desc),!unknown && a.gift && h('b',{},'另赠 · '+a.gift.label)),
      action || h('span',{class:'honor-locked'},svg('lock'),'秘密成就'));
  }
  function render(options={}) {
    const rows=ACHS.map(achievementRow);
    const ready=rows.filter(row=>row.status===1).map(row=>row.a.id);
    const done=rows.filter(row=>row.status>0).length;
    const filter=key=>rows.filter(row=>key==='all'||row.section===key);
    head.replaceChildren(h('strong',{},'小镇成就'),h('b',{},done+' / '+rows.length),notice,
      h('button',{'data-ach-claim-all':'',disabled:!ready.length || !available(),onclick:invoke(btn=>collect(ready,btn))},
        ready.length?'全部领取 · '+ready.length:'暂无可领'));
    tabs.replaceChildren(...honorSections.map(([key,name])=>{
      const group=filter(key), count=group.filter(r=>r.status).length;
      const pending=group.some(r=>r.status===1);
      return h('button',{'data-ach-tab':key,'aria-pressed':String(key===section),
        'aria-label':name+'，已达成 '+count+' 项'+(pending?'，有待领取':''),
        class:pending?'has-prize':'', onclick:invoke(()=>{
          section=key; render(); tabs.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
        })},name,h('small',{},count+'/'+group.length));
    }));
    const shown=filter(section).sort(byProgress);
    const focus=shown.find(r=>r.a.id===options.id) || shown[0];
    let active;
    list.replaceChildren(...shown.map(row=>{
      const {a,status,value}=row, wearing=wornAchievement(source)?.id===a.id;
      const ongoing = value !== null;
      const stateText = ongoing ? fmt(value)+'/'+fmt(a.need)
        : status===1 ? '可领取' : wearing ? '佩戴中' : status===2 ? '已收藏' : '未发现';
      const label = ongoing ? title(a,status)+'，'+stateText+'，还差 '+fmt(a.need-value) : title(a,status)+'，'+stateText;
      const item=h('button',{class:'ach-item'+(status===1?' ready':status===2?' done':''),'data-ach-id':a.id,
        'aria-label':label, title:label, onclick:invoke(btn=>show(a,btn))},
        medalIcon(a,status),h('b',{},title(a,status)),h('small',{},stateText),
        ongoing && h('progress',{class:'honor-progress',max:a.need,value,'aria-hidden':'true'}));
      if (row===focus) active=item;
      return item;
    }));
    show(focus.a,active);
    list.scrollTop=options.scroll || 0;
    if (options.focus) {
      active.focus({preventScroll:true});
      active.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    }
  }
  render(opts);
  const off=['reset','stateReplaced'].map(key=>bus.on(key,()=>panel?.close(true)));
  const cleanup=()=>off.forEach(unsubscribe=>unsubscribe());
  panel=ui.modal(body,{cls:'honor-modal',ariaLabel:'小镇成就',onBack:opts.onBack,backLabel:opts.backLabel,onClose:cleanup});
  if (panel.content!==body) cleanup();
  else if (opts.scroll) list.scrollTop=opts.scroll;
  return panel;
}
