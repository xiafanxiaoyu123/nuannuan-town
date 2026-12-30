import { h } from '../../core/util.js';
import { gameDate } from '../../shared/calendar.js';
import { changeCoastInk, chooseCoastStamp } from '../../core/coast-actions.js';
import { COAST_BOOK, coastPages, INKS } from '../../shared/coast-sketches.js';
import { COAST_SITES } from '../../shared/coast-sites.js';
import { coastArt } from './art.js';

export function albumPage(ctx,site) {
  const {source,action}=ctx, record=source.live.coast;
  const prints=Object.values(record.prints);
  const stars=prints.filter(print=>print.clean).length;
  const title=ctx.header('两岸手绘册',prints.length+'/12 · 金星 '+stars,action('return',()=>ctx.field(),'回到现场'));
  const tabs=Object.keys(COAST_SITES).map(id=>{
    const tab=action(id,()=>ctx.album(id),COAST_SITES[id].name);
    tab.setAttribute('aria-pressed',String(site===id));
    return tab;
  });
  const pages=coastPages(site).map((item,i)=>{
    const saved=record.prints[item.id];
    const local=site===ctx.site;
    const choose=()=>saved?ctx.print(item):local?ctx.field(item):ctx.toOther();
    const label=saved ? item.name : '画稿 '+(i+1);
    const status=saved ? (record.stamp===item.id?'当前邮戳':saved.clean?'★ 金星':'已收藏') : local?'去观察':'带我去';
    const image=saved?coastArt(item.id,saved.ink):h('span',{class:'coast-blank'},i+1);
    const tile=action('page-'+item.id,choose,image,h('span',{},label,h('b',{},status)));
    tile.className='coast-tile';
    return tile;
  });
  const route=site===ctx.site?null:action('other',ctx.toOther,'带我去');
  const shelf=h('section',{class:'coast-shelf'},h('nav',{},tabs,route),h('div',{class:'coast-tiles'},pages));
  return {name:'album',nodes:[title,shelf],focus:tabs[site==='tidepool'?0:1]};
}

export function printPage(ctx,item,fresh) {
  const {source,action,pages,game}=ctx, before=source.live.coast;
  const print=before.prints[item.id], selected=before.stamp===item.id;
  const collection=Object.keys(before.prints).length;
  const title=ctx.header(fresh?'已收入手绘册':'两岸手绘册',collection+'/'+COAST_BOOK.length,
    action('album',()=>ctx.album(item.site),'翻看画册'));
  const date=gameDate(print.day);
  const caption=h('div',{class:'coast-imprint'},h('b',{},item.name),h('span',{},date.month+'月'+date.day+'日'),
    h('span',{},print.clean?'★ 一笔金星':'已收藏'));
  const card=h('article',{class:'coast-print'},h('div',{},coastArt(item.id,print.ink),caption,h('p',{},item.caption)));
  function apply(error,key) {
    if (error) return game.ui.toast(error);
    const desk=title.parentElement;
    ctx.print(item);
    desk?.querySelector('[data-coast-act="'+key+'"]')?.focus({preventScroll:true});
  }
  const inks=INKS.map((name,i)=>{
    const button=action('ink-'+i,()=>apply(changeCoastInk(source,before,item.id,i),'ink-'+i),name);
    button.setAttribute('aria-pressed',String(print.ink===i));
    return button;
  });
  const stamp=action('stamp',()=>apply(chooseCoastStamp(source,before,selected?'':item.id),'stamp'),selected?'取下邮戳':'用作邮戳');
  stamp.setAttribute('aria-pressed',String(selected));
  const next=pages.find(p=>!before.prints[p.id]);
  const replay=item.site===ctx.site ? action('again',()=>ctx.field(item),'再画一次') : null;
  const more=next ? action('next',()=>ctx.field(next),'继续观察') :
    collection<COAST_BOOK.length ? action('other',ctx.toOther,'去另一岸') : action('album-all',()=>ctx.album(item.site),'看全册');
  more.className='is-main';
  const colors=h('div',{class:'coast-row'},inks);
  const rail=h('aside',{class:'coast-rail coast-print-controls'},h('h3',{},collection===COAST_BOOK.length?'十二幅海岸画齐了':'给画稿换一片天空'),
    colors,h('p',{class:'coast-clue'},selected?'这枚邮戳已经印在花愿邮局的信纸上。':'选作邮戳，就能在花愿邮局的信纸上看到它。'),
    stamp,h('div',{class:'coast-row'},replay,more));
  return {name:'print',nodes:[title,card,rail],focus:more};
}
