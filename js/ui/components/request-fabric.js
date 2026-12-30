// 作品订单中的选布、配色提示和染坊入口，资格与交付仍由同一个规则层判断。
import { h } from '../../core/util.js';
import { S } from '../../core/state.js';
import { clothMainColor, fabricClothsFor } from '../../core/requests.js';
import { expandThumb, PALETTE, THUMB, PATTERNS, colorName } from '../../shared/dye.js';

// 作品订单：把存档里的 16×12 色号还原成小布样（与染坊布料柜同一套数据，尺寸按委托卡片缩小）
export const clothThumb = (cloth, scale = 3) => {
  const cells = expandThumb(cloth?.thumb);
  const canvas = h('canvas', { class: 'req-cloth-thumb', width: THUMB.cols * scale, height: THUMB.rows * scale });
  const g = canvas.getContext?.('2d');
  if (g) for (let z = 0; z < THUMB.rows; z++) for (let x = 0; x < THUMB.cols; x++) {
    const owner = cells[z * THUMB.cols + x];
    g.fillStyle = owner ? PALETTE[owner] : '#fdf7ef';
    g.fillRect(x * scale, z * scale, scale, scale);
  }
  return canvas;
};
export const clothName = (cloth) => {
  if (typeof cloth?.name === 'string' && cloth.name) return cloth.name.slice(0, 40);
  const names = (cloth?.players || []).map((p) => p.name).slice(0, 3).join('、');
  return names ? `${names}的染色布` : '一块染色布';
};
// 一块布的简短说明：主色名 +（有图案时）图案名，让玩家一眼看出为什么合格
export const clothNote = (cloth) => {
  const main = colorName(clothMainColor(cloth?.thumb));
  const pattern = PATTERNS[cloth?.pattern]?.name || (cloth?.mode === 'pattern' ? '合作印花' : '');
  return pattern ? `${main}主色 · 图案${pattern}` : `${main}主色`;
};
// 布料委托还没有合格的布时：一步步说清楚去哪、选什么、怎样算合格
export const fabricGuide = (d) => {
  const byColor = d.by === 'color', want = byColor ? colorName(d.color) : PATTERNS[d.pattern]?.name || '合作印花';
  const steps = byColor
    ? ['点下面「去奇想染坊」，进单机 →「染色大乱斗」', `开局前在「颜色」里选「${want}」（已帮你选好）`, `让${want}在整块布上占得最多，成为这块布的主色`, '回来委托面板，点那块布交付']
    : ['点下面「去奇想染坊」，进趣味挑战 →「奇想印花挑战」', `选「${want}」图案（已帮你选好），用挑战模式开始（练习模式不出布）`, '印完这一局，布上就带着这个图案', '回来这张委托卡，点那块布交付'];
  const last = S.dye?.clothsList?.[0];
  const lastLine = last && byColor && clothMainColor(last.thumb) !== d.color ? `你最近一块布是${colorName(clothMainColor(last.thumb))}主色，不合格；对手少一点、强度选「轻松」更容易拿第一。` : '';
  return h('div', { class: 'req-fabric-guide', 'data-req-fabric-guide': d.by },
    h('b', {}, '怎么做这块布'),
    h('ol', {}, ...steps.map((t) => h('li', {}, t))),
    h('p', { class: 'fine' }, `${byColor ? '主色看整块布上出现最多的颜色' : '图案看印花那一局选的图案'}；一块布只能交一次。${lastLine}`));
};
// 「去奇想染坊」直接带着委托要的颜色/图案打开对应页
export const fabricDyeOpts = (d) => d?.type !== 'fabric' ? null
  : d.by === 'color' ? { layer: 'solo', color: d.color }
    : { layer: 'challenge', pattern: d.pattern };

export function chooseCloth(r, click, turnIn) {
  const pool = fabricClothsFor(r.def);
  return h('div', { class: 'req-fabric-pick', 'data-req-cloth-pick': r.id },
    h('p', {}, '有 ' + pool.length + ' 块符合要求，点一块交给' + r.npc.name + '。作品仍可收藏，每块只能交一次。'),
    h('div', {class:'row'}, pool.map(cloth => h('button', {
      type:'button', class:'req-fabric-option', 'data-req-cloth':cloth.id || '', title:clothName(cloth),
      onclick:click(e => turnIn(e, cloth)),
    }, clothThumb(cloth), h('span', {}, h('b',{},clothName(cloth)), h('small',{},clothNote(cloth)))))));
}
