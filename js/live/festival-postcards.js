// 节庆邮票。图案只取已知配色与造型，名称和留言由外层作为文本显示。
import { h } from '../core/util.js';
import { FLOWERS, RIBBONS } from './festival-spring.js';

const dots = (count, shape) => Array.from({ length: count }, (_, i) => shape(i)).join('');
const swatch = (table, id, fallback) => typeof id === 'string' && Object.hasOwn(table, id) ? table[id].color : fallback;

function wreath(data) {
  const defaults = ['pink', 'cream', 'leaf', 'sun', 'blue', 'cream', 'pink', 'leaf'];
  const petals = Array.isArray(data.flowers) && data.flowers.length ? data.flowers.slice(0, 12) : defaults;
  const ribbon = swatch(RIBBONS, data.ribbon, '#c35473');
  const blooms = petals.map((flower, i) => {
    const color = swatch(FLOWERS, flower, '#f9b1c2');
    return '<g transform="rotate(' + (360 * i / petals.length) + ' 50 47) translate(50 17)">' +
      '<path d="M-5 3Q-20 5 -20 -6Q-9 -7 -5 3" fill="#7cba91"/>' +
      (flower === 'leaf'
        ? '<path d="M-10 5Q-8 -12 13 -10Q12 7 -10 5" fill="#8dcba5"/><path d="M-9 5L5 -5" stroke="#408069"/>'
        : '<g fill="' + color + '" stroke="#fffaef" stroke-width="1.3">' + dots(5, j =>
          '<ellipse transform="rotate(' + j * 72 + ')" cy="-5" rx="5" ry="6.4"/>') +
          '<circle r="3.5" fill="#e09a46"/></g>') + '</g>';
  }).join('');
  return '<circle cx="50" cy="47" r="30" fill="none" stroke="#52836c" stroke-width="9"/>' + blooms +
    '<path d="M50 75L28 66Q23 74 28 84L46 78L34 94L46 91L50 80L57 93L68 95L55 78L72 84Q77 74 72 66Z" fill="' + ribbon + '"/>' +
    '<circle cx="50" cy="76" r="6" fill="#ffe4a1"/>';
}

function drums() {
  return '<path d="M8 76Q17 68 29 76T52 76T74 76T96 76M20 86Q31 80 40 86T60 86T80 86" fill="none" stroke="#629eb8" stroke-width="4"/>' +
    '<g stroke="#83454a" stroke-width="2.2" transform="rotate(-9 50 50)"><rect x="17" y="35" width="67" height="41" rx="13" fill="#c95759"/>' +
    '<path d="M22 45L31 69L42 49L50 71L60 49L70 69L80 44" fill="none" stroke="#ffe3a6" stroke-width="3"/>' +
    '<ellipse cx="50" cy="36" rx="34" ry="14" fill="#ffdeb1"/><ellipse cx="50" cy="34" rx="29" ry="11" stroke="#eab483" fill="#fff6db"/></g>' +
    '<path d="M32 33L9 13M66 29L89 8" stroke="#a26c4e" stroke-width="7"/><path d="M31 32L9 12M65 28L89 7" stroke="#f4be75" stroke-width="4"/>' +
    '<path d="M48 19V7L60 4V15" stroke="#367b82" stroke-width="3" fill="none"/><g fill="#367b82"><ellipse cx="44" cy="18" rx="5" ry="4"/><ellipse cx="56" cy="15" rx="5" ry="4"/></g>';
}

function basket(data) {
  const baskets = Array.isArray(data.memories) ? data.memories.slice(0, 3).map(m => Array.isArray(m?.basket) ? m.basket.slice(0, 6) : []).flat() : [];
  const apple = baskets.length ? Math.min(3, baskets.filter(id => id === 'apple').length) : 2;
  const apples = dots(apple, i => '<g transform="translate(' + (19 + i * 18) + ' ' + (48 - i % 2 * 9) + ')"><circle r="12" fill="#c4584f"/><path d="M0 -11q-7 -11 7 -10" stroke="#69824e" stroke-width="4" fill="none"/><circle cx="-4" cy="-4" r="3" fill="#ffb798"/></g>');
  return '<path d="M18 55C21 3 80 3 82 55" stroke="#af7543" stroke-width="7" fill="none"/>' +
    '<path d="M26 62L12 16M35 55L37 9" stroke="#d49434" stroke-width="4"/>' +
    '<path d="M12 17L5 21L7 31L17 33L18 21ZM36 9L30 16L29 28L41 26L43 16Z" fill="#f6bd47"/>' +
    '<g fill="#e77b32"><circle cx="58" cy="46" r="17"/><circle cx="78" cy="46" r="17"/></g><ellipse cx="68" cy="46" rx="12" ry="19" fill="#f59a32"/>' +
    '<path d="M66 28Q65 16 76 20" stroke="#5f8f50" stroke-width="5" fill="none"/>' + apples +
    '<path d="M9 56H91L82 84Q49 95 19 84Z" fill="#cd8842"/><path d="M14 65H86M17 76H83M25 55L31 84M49 55V85M74 55L68 84" stroke="#ffda80" stroke-width="4"/>' +
    '<rect x="6" y="51" width="88" height="10" rx="5" fill="#9d5d40"/>';
}

function snowFriend(data) {
  const scarf = data.scarf === 'blue' ? '#3f83bd' : '#c95676';
  const props = Array.isArray(data.props) ? data.props.slice(0, 8) : ['carrot', 'twig', 'berry'];
  const hat = data.hat === 'none' ? '' : data.hat === 'bucket'
    ? '<path d="M32 21L37 5H62L67 21Z" fill="#7396b3"/><path d="M29 21H70" stroke="#33648f" stroke-width="5"/>'
    : '<path d="M29 24Q50 -14 71 24Z" fill="#5c948a"/><circle cx="50" cy="7" r="6" fill="#f4bc52"/><path d="M30 23H70" stroke="#417a71" stroke-width="7"/>';
  const eyes = data.face === 'sleepy' ? '<path d="M39 34Q43 37 46 34M54 34Q57 37 61 34" stroke="#3e5168" stroke-width="2.5" fill="none"/>'
    : '<circle cx="41" cy="34" r="2.6" fill="#3e5168"/>' + (data.face === 'wink' ? '<path d="M56 35L62 33" stroke="#3e5168" stroke-width="3"/>' : '<circle cx="59" cy="34" r="2.6" fill="#3e5168"/>');
  return (props.includes('twig') ? '<path d="M26 65L9 48M73 65L91 47M16 55L6 57M84 54L94 55" stroke="#a37c60" stroke-width="3.5"/>' : '') +
    '<g fill="#fffdf8" stroke="#97bdd0" stroke-width="2"><ellipse cx="50" cy="76" rx="31" ry="18"/><circle cx="50" cy="55" r="24"/><circle cx="50" cy="31" r="20"/></g>' +
    hat + eyes + '<g fill="#fab8be"><ellipse cx="37" cy="40" rx="4" ry="2"/><ellipse cx="63" cy="40" rx="4" ry="2"/></g>' +
    (props.includes('carrot') ? '<path d="M48 36L59 39L48 41Z" fill="#e57c36"/>' : '') +
    '<path d="M29 46Q51 54 71 46M62 52L68 72" fill="none" stroke="' + scarf + '" stroke-width="8"/>' +
    (props.includes('berry') ? '<g fill="#597498"><circle cx="50" cy="64" r="3"/><circle cx="50" cy="75" r="3"/></g>' : '') +
    (props.includes('bell') ? '<circle cx="50" cy="53" r="5" fill="#efb044"/>' : '');
}

const PAINTERS = { sakura: wreath, summer: drums, harvest: basket, snow: snowFriend };

export function festivalStamp(kind, data) {
  const art = PAINTERS[kind](data || {});
  return h('span', { class: 'fest-stamp', 'aria-hidden': 'true',
    html: '<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round">' + art + '</svg>' });
}
