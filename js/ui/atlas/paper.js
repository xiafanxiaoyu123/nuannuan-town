// 纸面底图与场景共用街道、门廊与季节。SVG 只接收本地画稿、数值坐标和固定色表。
import { h } from '../../core/util.js';
import { HOMES } from '../../shared/residents.js';
import { ISLAND, PATHS, PIER, PLAZA } from '../../world/town/layout.js';
import { BANDSTAND } from '../../shared/bandstand-site.js';

const THEMES = {
  spring: ['#c9e8ae','#81b98a','#66a779','#f3adaf','#f9e19a','#5b946c'],
  summer: ['#b6dfa2','#5ab29a','#50a77d','#8dc496','#ffc682','#3f826d'],
  autumn: ['#eed99a','#cba267','#c78f51','#e57f58','#ebbd63','#a06d4c'],
  winter: ['#eaf3e7','#aecdc7','#70aca6','#b6cbe0','#e9b3ae','#528b96'],
};
const SHOPS = {
  home:'#e47477',cafe:'#e77783',flower:'#69b298',tailor:'#9978b9',boutique:'#ef8792',
  postOffice:'#ca6655',dye:'#6d93bd',shop_bistro:'#df8955',nhomeDoor:'#86b2ae',buildSite:'#dcab63',
};
const GROVES = [
  [-46,-15,5],[-42,-17,7],[-27,-16,7],[-20,-16,6],[-12,-16,6],[1,-18,8],[12,-18,4],[33,-17,10],[49,-17,10],[59,-15,7],
  [-46,-1,5],[-25,-2,3],[-17,-3,5],[-11,-2,3],[47,-8,10],[58,-9,5],[-49,12,5],[-42,15,5],
  [-28,9,7],[-20,14,6],[-12,9,5],[-3,12,4],[12,9,3],[28,9,5],[44,12,8],[53,16,5],[61,9,8],
];

export function drawPaper(page, town, season) {
  const [x0,z0,x1,z1] = page.bounds, colors = THEMES[season] || THEMES.spring;
  const [ground,grass] = colors;
  const envelope = `x="${-ISLAND.w/2}" width="${ISLAND.w}" height="${ISLAND.d}" rx="${ISLAND.r}"`;
  const roads = PATHS.map(([l,r,t,b]) => `<rect x="${l}" y="${t}" width="${r-l}" height="${b-t}" rx=".6"/>`).join('');
  const note = town.inter.filter(p => SHOPS[p.id]).map(p => building(p.x,p.z-1.3,SHOPS[p.id],p.id==='home'?1.17:.9,p.id!=='home')).join('');
  const doors = Object.values(HOMES).map(house=>building(house.x,house.z+1.35,house.roof,.83,false)).join('');
  const garden = GROVES.filter(([x,z])=>x>x0-6&&x<x1+6&&z>z0-5&&z<z1+6).map(([x,z,n])=>grove(x,z,n,colors)).join('');
  const sea = Array.from({length:76}, (_,i) => {
    const x = -52 + (i*29)%120, y=22 + (i*7)%11;
    return `<path d="M${x} ${y}q.6 .4 1.3 0t1.3 0" opacity="${.28+(i%7)*.055}"/>`;
  }).join('');
  return h('div',{class:'atlas-paper','aria-hidden':'true',html:`<svg viewBox="${x0} ${z0} ${x1-x0} ${z1-z0}" preserveAspectRatio="none">
    <g fill="none" stroke="#fffcdb" stroke-width=".32" stroke-linecap="round">${sea}</g>
    <g stroke="#fff3d6"><rect ${envelope} y="-20" stroke="#cceedd" stroke-width="2.2" fill="#ecd5a4"/>
      <rect ${envelope} y="-21" stroke="#ffeac4" stroke-width="1.08" fill="${ground}"/></g>
    <g fill="${grass}" opacity=".38">${GROVES.map(([x,z,n])=>`<ellipse cx="${x}" cy="${z}" rx="${n*.62}" ry="2.45"/>`).join('')}</g>
    <path d="M-18 6L-18 16Q-18 18 -10 18H3M7 17H29L40 12M31 6L30 16" stroke="#fff1cc" opacity=".58" stroke-width="1" fill="none" stroke-linecap="round"/>
    <g fill="#ffe8bc">${roads}</g>
    <path d="M-42 4H-1M12 4H60M-20 4V-6M6 -3V-9M-8 -9H18M6 10V19" stroke="#d7966a" opacity=".65" stroke-width=".17" stroke-dasharray=".55 .6" fill="none"/>
    ${pier()}${square()}${garden}${doors}${note}
    <g transform="translate(${BANDSTAND.x},${BANDSTAND.z})"><ellipse rx="2.7" ry="1.8" fill="#9fb373"/>
      <circle r="2.2" fill="#bb6a52" stroke="#ffdf8e" stroke-width=".42"/><path d="M-1.1 .6v-1.8l1.8-.42V.23" stroke="#fff7b8" stroke-width=".32" fill="none"/>
      <circle r=".52" cx="-1.46" cy=".68" fill="#fff7b8"/><circle r=".52" cx=".34" cy=".3" fill="#fff7b8"/></g>
    <g transform="translate(-12.5,19)"><path d="M0 .5V8.4" stroke="#faf0c4" stroke-width="2.62"/>
      <path d="M0 .5V8.4" stroke="#fb8e8a" stroke-width="2.64" stroke-dasharray=".72 .72"/>
      <path d="M-3 8.4q3-5 6 0l-.5 1.7h-5Z" fill="#e37b85" stroke="#fffbda" stroke-width=".27"/></g>
  </svg>`});
}

function grove(x,z,n,colors) {
  const trunk = colors[5];
  return Array.from({length:n}, (_,i) => {
    const size=.62+((i*13+Math.abs(x))%7)*.107;
    const hue=colors[2+(i+Math.abs(x))%3];
    return `<g transform="translate(${x + (i - n*.5)*1.08} ${z+Math.sin(i+x)*1.27}) scale(${size})">
      <ellipse rx="1.45" ry=".78" fill="${trunk}" opacity=".32"/>
      <path d="M0 -1.4V0" stroke="#94724e" stroke-width=".41"/>
      <path d="M-1.3-1.74a1 1 0 0 1 .35-.95C-.6-4 .74-4 1-2.65 2-1.8 1.3-.64.15-.63C-.9-.61-1.5-1-1.3-1.74" fill="${hue}" stroke="${trunk}" stroke-width=".13"/>
      <path d="M-.72-2.46q.32-.72.83-.65" stroke="#fff5cc" stroke-width=".34" fill="none" stroke-linecap="round" opacity=".76"/></g>`;
  }).join('');
}

function building(x,z,roof,size,shop) {
  return `<g transform="translate(${x},${z}) scale(${size})" stroke="#92634d" stroke-linejoin="round" stroke-width=".15">
    <ellipse cx=".25" cy="-.38" rx="2.99" ry="1.37" fill="#726645" opacity=".22" stroke="none"/>
    <path d="M-2.15 0V-2.94H2.15V0Z" fill="#fff6d6"/>
    <path d="M-.46 0v-1q.46-.77.92 0v1" fill="#af7058"/>
    <path d="M-1.69-.52v-1h.79v1Zm2.6 0v-1h.79v1Z" fill="#95d6da"/>
    <path d="M.98-3.28v-1.39h.77v1.82Z" fill="#c77c67"/>
    <path d="M-2.56-2.24l.81-1.93h3.47l.83 1.93Z" fill="${roof}"/>
    <path d="M-1.74-3.88h3.4" stroke="#fff6d3" stroke-width=".24" opacity=".6"/>
    ${shop ? `<path d="M-2.54-2.02h5.08" stroke="#fff6d0" stroke-width=".53"/><path d="M-2.54-2.02h5.08" stroke="${roof}" stroke-width=".53" stroke-dasharray=".6 .55"/>`
      : '<path d="M-1.12-2.3L0-3.66l1.12 1.36Z" fill="#fff2cf"/><circle r=".24" cy="-2.77" fill="#9fdad9"/>'}
  </g>`;
}

function pier() {
  const [x1,x2,z1,z2] = PIER;
  return `<rect x="${x1-.45}" y="${z1}" width="${x2-x1+.9}" height="${z2-z1}" fill="#c8916f" rx=".35" stroke="#8a5c48" stroke-width=".2"/>
  <path d="M6 19V27" stroke="#ffda9d" stroke-width="2.7" stroke-dasharray=".66 .14"/>
  <g transform="translate(14 25) rotate(15)"><path d="M-2.6 0H2.6l-1 1.25h-3.2Z" fill="#b96551"/>
    <path d="M-.4-.3v-4L2-.3ZM-.8-.3h-1.6l1.6-2.8Z" fill="#fff7ce"/></g>`;
}

function square() {
  return `<g transform="translate(${PLAZA.x},${PLAZA.z})">
    <circle r="${PLAZA.r}" fill="#fff1c8" stroke="#d6a779" stroke-width=".44"/>
    <circle r="5.3" fill="none" stroke="#e7927e" stroke-dasharray=".84 .95" stroke-width=".53"/>
    <ellipse rx="3.76" ry="3.15" fill="#79c5ca" stroke="#f6c690" stroke-width=".58"/>
    <ellipse rx="2.55" ry="1.96" fill="none" stroke="#f4f8de" stroke-width=".18"/>
    <path d="M0-3Q.5-6 2-4M0-3Q-.5-6-2-4" stroke="#58afba" stroke-width=".54" fill="none"/>
    <ellipse rx="1.62" ry="1.06" cy="-1.85" fill="#83dbdd" stroke="#ffda9e" stroke-width=".48"/>
    <circle r=".72" cy="-3" fill="#e8a844" stroke="#fff8cf" stroke-width=".26"/></g>`;
}
