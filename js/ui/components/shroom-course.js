// 横轴直接使用判定时刻。场上的落点与下方时机条共用一个目标区间。
import { h } from '../../core/util.js';

const seasons = {
  spring:['#a6dfed','#8ccfac','#e9f4af','#e68a9f'],
  summer:['#87d0ec','#62b99c','#c3e774','#f7ab45'],
  autumn:['#ffd4ad','#d7a162','#ffce84','#c65742'],
  winter:['#c5daf9','#95b9cf','#ebf7ff','#978fff'],
};
function landing(id, hue) {
  if (id === 'shade') return '<path d="M-18 1v-13h36V1M-21-7h42v4h-42Z" fill="#c98854" stroke="#905337" stroke-width="1.8"/>';
  if (id === 'snow') return '<path d="M-24 0Q-20-16-10-10Q-2-24 10-12Q22-15 26 0Z" fill="#fff" stroke="#9bcde1" stroke-width="1.5"/>';
  if (id === 'lamp') return '<path d="M0 1v-25M-6 0H6M-6-26L-8-37H8L6-26Z" fill="#fff298" stroke="#614f69" stroke-width="3"/><path d="M-11-39L0-48 11-39Z" fill="#785370"/>';
  return [-16,-7,3,13,19].map((x,i)=>`<g transform="translate(${x} ${-8-(i%3)*3})"><path d="M0 0v14" stroke="#4b9d6e" stroke-width="2.6"/><circle r="6" fill="${i%2?hue:'#fff6cd'}"/><circle r="2.3" fill="#eb944b"/></g>`).join('');
}

const cap = '<path d="M-7 0V-10H7V0Z" fill="#fff1cd" stroke="#a15745" stroke-width="1.3"/><path d="M-16-9A16 13 0 0 1 16-9Q0-4-16-9Z" fill="#ec5f68" stroke="#aa3c52" stroke-width="1.6"/><path d="M-8-13h.1M1-17h.1M10-12h.1" stroke="white" stroke-linecap="round" stroke-width="4"/>';

export function shroomCourse(season, route) {
  const [a,b] = route.window, [sky,hill,grass,hue] = seasons[season] || seasons.spring;
  const line = `M20 77Q200 -45 380 77`;
  const body = h('div',{class:'shroom-view','aria-hidden':'true',html:`
    <svg viewBox="0 0 400 116" preserveAspectRatio="none">
      <rect width="400" height="116" fill="${sky}"/>
      <circle cx="350" cy="24" r="15" fill="#fff2ae"/>
      <path d="M30 31q4-12 16-9q10-17 28 0q12-3 15 9zM246 47q5-15 14-9q12-16 24 0q13-2 17 9z" fill="#fff" opacity=".82"/>
      <path d="M0 59 Q42 28 102 73T210 62T301 56T400 38V112H0Z" fill="${hill}"/>
      <path d="M0 69 Q62 55 134 76T282 69T400 73V119H0Z" fill="${grass}"/>
      <path d="M20 91H380" stroke="#fdf0c9" stroke-width="14" stroke-linecap="round"/>
      <rect x="${20+360*a}" y="10" width="${(b-a)*360}" height="86" rx="12" fill="#fffce8" opacity=".58"/>
      <path d="M${20+360*a} 92h${(b-a)*360}" stroke="#208677" stroke-width="7" stroke-linecap="round"/>
      <path d="${line}" stroke="#fff" stroke-width="3.3" stroke-dasharray="3 6" stroke-linecap="round"/>
      <g transform="translate(${20+180*(a+b)} 88)">${landing(route.id,hue)}</g>
      <g transform="translate(20 88)">${cap}</g>
      <g transform="translate(380 88)">${cap}</g>
    </svg>
    <svg data-jumper viewBox="-13 -13 26 26"><circle r="10" fill="#fff6d8" stroke="#a34750" stroke-width="2"/>
      <path d="M-11-4Q-5-15 9-9L11-3Q0-6-11-4Z" fill="#f16976"/><path d="M-4 0v1M4 0v1" stroke="#653534" stroke-linecap="round" stroke-width="2.4"/>
      <path d="M-2 4q2 2 4 0" stroke="#bd4d53" stroke-width="1.7" fill="none"/>
    </svg>`});
  const jumper = body.querySelector('[data-jumper]');
  const marker = h('i');
  const bar = h('div',{class:'fun-shroom-bar'},h('span',{style:{left:100*a+'%',width:100*(b-a)+'%'}}),marker);
  function move(t, landed) {
    jumper.style.left = 5+90*t+'%';
    jumper.style.top = (landed?77:77-244*t*(1-t))/1.16+'%';
    jumper.style.rotate = (landed?0:t*360)+'deg';
    marker.style.left = t*100+'%';
    bar.classList.toggle('in-range', t>=a && t<=b);
  }
  move(0);
  return { body, bar, move };
}

export function jumpAlbum(routes, seasons, cards) {
  return h('div',{class:'jump-album'},routes.map(route=>{
    const done=cards.includes(route.id);
    return h('div',{ 'data-jump-card':route.id, class:done?'collected':'' },
      h('span',{html:`<svg viewBox="-32 -54 64 60" aria-hidden="true">${landing(route.id,'#f2646e')}</svg>`}),
      h('b',{},route.landing), h('small',{},done?'✓ 已收集':route.seasons.map(s=>seasons[s]).join('、')+'季'));
  }));
}
