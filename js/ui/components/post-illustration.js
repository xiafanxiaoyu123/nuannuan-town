// 本地矢量明信片，图案只取自固定画稿。以 viewBox 裁取景色，窄窗口也不会压扁。
import { h } from '../../core/util.js';

const PALETTES = {
  dawn:   ['#9bd8e2', '#ffddaa', '#b7bd94', '#739e7d', '#346e67', '#e66659'],
  rain:   ['#71a0c1', '#c7eadc', '#8bb6ae', '#508d91', '#2b5d70', '#f4b946'],
  tide:   ['#72c4db', '#fff0c1', '#8dbeb8', '#419fae', '#245a78', '#e96758'],
  picnic: ['#b5dbcc', '#ffecb4', '#d9bc78', '#84a46b', '#366f56', '#d85b50'],
  dusk:   ['#a181b7', '#ffbf86', '#d68e88', '#9d6b85', '#534369', '#fc945f'],
  wheel:  ['#6aaed7', '#ffd5be', '#91b8d0', '#598fb7', '#315377', '#de5872'],
  bread:  ['#a7ced5', '#fff2d8', '#cfac85', '#ae8669', '#6a595d', '#c25948'],
  night:  ['#303960', '#a385b5', '#77679e', '#4d5689', '#273a5a', '#ed8958'],
};
const PAPER = '#fff7df';
const group = (x, y, art, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`;
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, ink, width = 2) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${width}"/>`;
const circle = (x, y, r, ink) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ink}"/>`;
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const tree = (x, y, s, ink) => group(x, y, path('M0 0v-22l-10 1 5-9h-3l8-16 8 16H5l5 9-9-1V0Z', ink), s);

function cottage(x, y, s, roof, ink, light) {
  return group(x, y, [
    path('M-39 0v-34h78V0Z', '#dfad7f'), path('M-14 0v-34L9-58l24 24V0Z', PAPER),
    path('M-33-46h6v-18h-6Z', ink), path('M-48-32l20-27H9l-25 27Z', roof),
    line('M-18-32L9-60l29 28', roof, 6), path('M2 0v-18q7-9 14 0V0Z', ink),
    path('M-34-23h12v13h-12z M20-21h9v11h-9Z', light), circle(9,-33,6,ink), circle(9,-33,4,light),
    line('M-28-23v13m-6-7h12 M-40 0h74', ink, 1.5),
  ].join(''), s);
}

function sky(art, skyColor, horizon, ink) {
  const evening = ['dusk','night'].includes(art);
  const stars = repeat(30, i => {
    const x = i * 121 % 400, y = i * 73 % 83;
    return i % 5 ? circle(x, y, 1.2, PAPER) : group(x, y, path('M0-5l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z', PAPER));
  });
  const cloud = path('M0 0q-2-9 12-8 7-21 28-6 9-4 18 6 15-1 17 8Z', PAPER);
  return [
    path('M0 0H400V198H0Z', skyColor), path('M0 105Q135 28 400 67v87H0Z', horizon),
    circle(302, 55, 30, '#fff0ad'),
    art === 'night' ? circle(314, 44, 27, skyColor) : '',
    evening ? stars : `<g opacity=".8">${group(36,40,cloud)}${group(152,58,cloud,.54)}${group(314,47,cloud,.75)}</g>`,
    evening || art === 'rain' ? '' : line('M203 31q5-3 9 2 4-7 9-6 M236 21q5-3 8 1 3-5 7-5', ink, 1.8),
  ].join('');
}

function ferrisWheel(ink, paint) {
  return group(147, 78, [
    line('M-23 67L0 0l23 67M-30 67h60', ink, 6),
    `<circle r="54" fill="none" stroke="${PAPER}" stroke-width="4"/>`,
    repeat(12, i => {
      const x = 54 * Math.cos(i * Math.PI / 6), y = 54 * Math.sin(i * Math.PI / 6);
      return line('M0 0L' + x + ' ' + y, PAPER, 1.7)
        + group(x,y, path('M-7 3h14v8q-7 4-14 0Z', i % 2 ? paint : '#ffce76') + line('M-6 3l6-4 6 4', ink));
    }),
    circle(0,0,9,paint), circle(0,0,5,PAPER),
  ].join(''));
}

function coast(art, ink, paint) {
  const boat = group(132,129, [
    path('M-44-8h95L38 4h-66Z', ink), line('M3-8v-92', ink, 3),
    path('M-1-96Q-46-54-41-17H-1Z', PAPER), path('M8-72v55h40Z', paint),
    path('M-2-100l-22 6 22 6Z', paint), line('M-29-2H36', PAPER),
  ].join(''));
  return path('M0 112H400V200H0Z', art === 'wheel' ? '#5786ad' : '#4ca9b2')
    + repeat(15, i => line('M' + (i * 89 % 390) + ' ' + (118 + i * 23 % 50) + 'h' + (12 + i * 5 % 43), '#b8e3db', 1.8))
    + (art === 'wheel' ? ferrisWheel(ink, paint) : boat)
    + group(335,122,path('M-10 0l4-57H6l6 57Z', PAPER) + path('M-7-44H8l1 13H-8ZM-13-57l13-12 13 12Z', paint) + circle(0,-51,3,ink));
}

function foreground(art, near, ink, accent) {
  if (art === 'wheel' || art === 'tide') return coast(art,ink,accent);
  if (art === 'rain') return group(119,132, line('M0-56V4q-1 18 16 7', PAPER, 5)
    + path('M-63-44Q-55-91 0-91T63-44q-18-9-32 0-31-10-62 0-16-9-32 0Z',accent)
    + path('M-31-44Q-28-85 0-91q30 10 31 47-31-10-62 0Z', '#ffe797') + circle(0,-92,4,accent));
  const light = art === 'night' || art === 'dusk' ? '#ffda85' : near;
  if (art === 'picnic') return path('M34 157l86-39 104 35-99 29Z', '#ffe9bc')
    + repeat(6,i => line('M' + (56+i*14) + ' ' + (147-i*6) + 'l94 34',accent,4))
    + group(121,129, line('M-23-13q22-67 46 0',ink,5) + path('M-33-26h66l-6 30h-54Z','#b07648')
      + line('M-31-18h62m-59 11h56','#f7c883',5) + circle(18,-29,10,accent) + circle(0,-31,9,'#ffce74'));
  const village = cottage(71,121,.78,ink,ink,light) + cottage(239,123,.63,accent,ink,light)
    + cottage(146,133,1.26,accent,ink,light) + tree(208,145,1.45,ink);
  if (art === 'bread') return village + repeat(3,i => circle(105-i*9,44-i*10,6+i*1.6,PAPER))
    + repeat(57,i => circle(i*87%400,i*35%175,1.6,PAPER));
  if (art === 'night' || art === 'dusk') return village + line('M0 34Q190 121 400 22',ink,2)
    + repeat(13,i => circle(i*32+9,40+Math.sin(i*Math.PI/12)*39-i,4,i%2?PAPER:'#ffbf68'));
  return village + line('M143 135q84 8 28 47','#fedb9f',12);
}

export function postIllustration(art) {
  const [skyColor, horizon, far, near, ink, accent] = PALETTES[art];
  const flowers = repeat(25, i => {
    const x = i * 107 % 402, y = 162 + i * 7 % 29;
    if (x > 77 && x < 284) return '';
    return group(x,y,line('M0 19l-2-20', near, 1.8) + circle(-2,0,3+i%3,[PAPER,accent,'#fdd078'][i%3]));
  });
  const painting = [
    sky(art, skyColor, horizon, ink),
    path('M0 100Q46 58 98 92Q145 68 199 100Q262 66 321 83Q374 62 400 73V200H0Z', far),
    path('M0 115Q87 90 169 108T400 95V200H0Z',near),
    repeat(14,i => tree(17+i*31,128-i%3*7,.62+i%4*.24,i%2 ? near : ink)),
    foreground(art,near,ink,accent),
    path('M0 126Q68 143 125 190L282 192Q347 138 400 146V200H0Z',ink), flowers,
    art === 'rain' ? repeat(36,i => line('M' + (i*157%400) + ' ' + (i*77%157) + 'l-4 8','#e0fbff',1.8)) : '',
  ].join('');
  return h('span', { class: 'post-art', 'aria-hidden': 'true', html: `<svg viewBox="0 0 400 198" preserveAspectRatio="xMidYMid slice"><g stroke="none">${painting}</g></svg>` });
}
