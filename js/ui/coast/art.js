import { h } from '../../core/util.js';
import { coastSubject } from '../../shared/coast-sketches.js';

// 共用版画底色。邮戳与手绘册只从固定画稿选图，玩家输入不参与 SVG 拼接。
const inks = [
  ['#b9e8e3','#f5ecaf','#64bfc5','#33969f','#467f72','#fffcde','#fffaf0'],
  ['#ffbea4','#ffedac','#e3837e','#a95877','#93556a','#fff6cd','#fff1dd'],
  ['#454e82','#e8c8e9','#516c9c','#33496e','#172f51','#ffe9bb','#fff7de']
];

const shore = {
  crab: `<g stroke="#a43c38" stroke-width="4" fill="none">
      <path d="M36 55L19 59L16 67M36 60L25 66L24 72M64 55L81 59L84 67M64 60L75 66L76 72M34 47L18 33M66 47L82 32"/>
    </g>
    <g fill="#e95e42" stroke="#b23b34" stroke-width="1.7"><path d="M25 31Q28 19 18 15L15 26L5 20C1 36 9 43 20 39Z"/>
      <path d="M68 27Q66 14 79 10L82 22L94 12C99 29 91 43 78 38Z"/>
      <rect x="24" y="35" width="52" height="32" rx="15"/></g>
    <path d="M30 57Q50 46 70 57Q50 73 30 57" fill="#fda461"/>
    <path d="M46 51Q50 55 54 51" fill="none" stroke="#792e34" stroke-width="2"/>
    ${eye(37,41,5)}${eye(63,41,5)}`,
  star: `<path d="M50 6C57 6 59 31 65 32S93 30 94 36S74 52 74 56S82 80 76 82S54 68 50 68S29 84 24 82S27 60 26 56S4 42 6 36S31 35 35 32S43 6 50 6Z" fill="#ed9642" stroke="#c96238" stroke-width="2"/>
    <path d="M50 16L54 43L83 37L59 52L72 74L50 58L28 74L41 52L17 37L46 43Z" fill="#ffc768"/>
    <g fill="none" stroke="#fff1b9" stroke-width="3.5" stroke-dasharray="1 6"><path d="M50 19V48L78 39M50 48L24 39M30 71L50 48L69 71"/></g>
    <circle cx="50" cy="48" r="6" fill="#fff1b9"/>`,
  shell: `<path d="M26 64L20 76H80L74 64" fill="#d68a6a"/>
    <path d="M46 77C22 58 5 43 8 30Q10 21 19 23Q18 13 32 15Q36 5 50 10Q64 5 68 15Q82 13 81 23Q90 21 92 30C95 43 78 58 54 77Z" fill="#ea927b" stroke="#bb5f64" stroke-width="2"/>
    <path d="M50 76L16 30L45 62L26 19L47 60L40 14L50 58L60 14L53 60L74 19L55 62L84 30Z" fill="#fff3c6"/>
    <path d="M28 57Q50 44 72 57M20 48Q50 26 80 48" fill="none" stroke="#fff1c4" stroke-width="2" stroke-dasharray="1 6"/>`,
  anemone: `<path fill="#c85877" d="M25 73Q35 67 30 41H69Q65 67 76 73Q50 83 25 73"/>
    <g fill="none" stroke-width="8">${Array.from({length:9},(_,i)=>{
      const x=9+i*10, y=13+(i*17)%21;
      return `<path d="M${32+i*4.5} 48Q${x-7} ${y+13} ${x} ${y}" stroke="${['#f38895','#ce536b','#ffc090'][i%3]}"/><circle cx="${x}" cy="${y}" r="5" fill="#ffd7a1"/>`;
    }).join('')}</g><ellipse cx="50" cy="50" rx="26" ry="11" fill="#e16179"/><ellipse cx="50" cy="49" rx="16" ry="6" fill="#ffe6a9"/>`,
  shrimp: `<path d="M31 31Q24 7 79 7M30 33Q10 12 6 29" fill="none" stroke="#9f4b41" stroke-width="2"/>
    <path d="M45 65L28 56Q15 64 35 71Q19 83 36 83L49 73" fill="#cc5546"/>
    <path d="M8 33L32 22Q57 12 78 27Q99 50 77 69Q62 81 40 74L48 62Q76 61 64 46Q60 43 39 51Q23 52 17 41Z" fill="#f78c65" stroke="#bf554a" stroke-width="2"/>
    <path d="M46 20L42 48M61 20L56 44M80 30L64 44M86 49L68 50M78 67L65 58M62 75L58 61" stroke="#ffe3b5" stroke-width="4"/>
    ${eye(31,33,5)}<path d="M43 53L32 59M52 51L44 57" stroke="#b85045" stroke-width="2"/>`,
  snail: `<path d="M12 70L19 58Q45 48 82 55Q96 58 95 64Q90 75 12 70Z" fill="#efa864"/>
    <path d="M74 56L76 38M83 55L91 42" stroke="#995657" stroke-width="3"/>${eye(76,38,4)}${eye(91,42,4)}
    <path d="M12 52L6 33L17 34L22 14L32 23L46 7L51 19L64 15L62 26C77 51 58 68 34 67Q14 65 12 52Z" fill="#c47383" stroke="#884761" stroke-width="2"/>
    <path d="M64 43C64 14 17 19 20 45S60 67 55 43S25 35 35 45Q40 52 44 43" fill="none" stroke="#ffcf93" stroke-width="5"/>`
};

function eye(x,y,r) {
  return `<circle cx="${x}" cy="${y}" r="${r+1.7}" fill="#fff9e3"/><circle cx="${x}" cy="${y}" r="${r}" fill="#292e43"/><circle cx="${x+1}" cy="${y-1}" r="1.6" fill="white"/>`;
}

const plumage = {
  gull: ['#fffdf2','#a1b6c4','#475b72','#fffdf2','#f5aa40'],
  tern: ['#f9f4df','#d8dfdf','#3a4254','#fffdf7','#c14f39'],
  egret: ['#fffdee','#fffbf4','#debfa1','#fffdee','#fbb447'],
  puffin: ['#fff4d8','#243650','#142840','#f7eee1','#f07338'],
  cormorant: ['#36576a','#284054','#1a2b45','#32475b','#ffbd50'],
  kingfisher: ['#ed9845','#258eb2','#234b80','#269cac','#203960']
};

function bird(id) {
  const [belly,wing,tip,head,bill]=plumage[id];
  const long=id==='egret' || id==='cormorant';
  const x=long?75:69, y=long?19:32;
  const tail=id==='tern'?'M31 43L1 35L15 48L2 64L40 55Z':'M31 41L3 49L8 59L42 53Z';
  return `<path fill="${tip}" d="${tail}"/>
    <path d="M46 46Q35 28 46 8Q66 28 60 44Z" fill="${wing}"/>
    ${long?`<path d="M39 56L5 75M49 56L21 74" stroke="#704844" stroke-width="2.8"/>
      <path d="M59 47Q75 39 67 32Q62 19 78 19" stroke="${belly}" fill="none" stroke-width="12"/>`:''}
    <path d="M18 49Q31 34 63 35L75 42Q72 62 50 62Q33 60 18 49" fill="${belly}"/>
    <path d="M53 54Q30 48 10 15Q50 17 63 41Z" fill="${wing}"/>
    <path d="M10 15L31 18L24 21L36 25L26 26L36 31L25 34Z" fill="${tip}"/>
    <path d="M36 27L53 42M31 31L46 43" stroke="#fffdf7" stroke-opacity=".5" stroke-width="2"/>
    <g transform="translate(${x} ${y})">
      <circle r="${long?10:15}" fill="${head}"/>
      ${['tern','puffin','kingfisher'].includes(id)?`<path d="M-15 0Q-15 -20 4 -15Q14 -12 15 -2Q3 -12 -15 0Z" fill="${tip}"/>`:''}
      <path fill="${bill}" d="${id==='puffin'?'M11 -6Q26 -3 23 12L9 6Z':long?'M8 -1L24 3L8 4Z':'M12 -3L30 2L12 5Z'}"/>
      ${eye(3,-1,2.7)}
    </g>`;
}

export function coastArt(id,ink=0) {
  const item=coastSubject(id);
  if (!item) return null;
  const [sky,sand,sea,dark,land,paper,foam]=inks[ink] || inks[0];
  const flying=item.site==='winddeck';
  const figure=flying ? bird(id) : shore[id];
  const edge=flying ? 100 : 32;
  const scene=`<svg viewBox="0 0 180 134" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill="${sky}" d="M0 0H180V134H0Z"/>
    <circle cx="142" cy="24" r="16" fill="${paper}"/>
    <path d="M-5 40Q20 18 41 34T98 34Q113 30 140 34T190 23V110H-5Z" fill="${sand}" opacity=".4"/>
    <path d="M0 93L18 75L27 81L41 76L74 104H0Z" fill="${land}"/>
    <path d="M0 ${edge}q22 -8 45 0t46 0t46 0t48 0V134H0Z" fill="${sea}"/>
    <path d="M0 116q22 -8 45 0t46 0t46 0t48 0V134H0Z" fill="${dark}"/>
    <g fill="none" stroke="${foam}" stroke-width="2.6" stroke-linecap="round" opacity=".8">
      <path d="M6 108Q13 110 22 107M126 113Q139 116 143 112M158 103H171M48 124H71M9 22H38M24 17H47"/>
      ${flying?'':'<circle cx="28" cy="75" r="6"/><circle cx="20" cy="61" r="2.8"/><circle cx="154" cy="51" r="4"/>'}
    </g>
    <g transform="translate(31 11) scale(1.18)" stroke-linecap="round" stroke-linejoin="round">${figure}</g>
    <path fill="${paper}" d="M149 80l3 7 6 2-6 2-3 7-2-7-6-2 6-2ZM32 35l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
  </svg>`;
  return h('span',{class:'coast-art',html:scene,role:'img','aria-label':item.name});
}
