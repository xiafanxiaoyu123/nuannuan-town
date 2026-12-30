// 奇想染坊大厅图标：全部用游戏里的模型渲染（core/icons.js），大厅只按用途取图。
import { h } from '../../core/util.js';
import { S } from '../../core/state.js';
import { uiMode3dIcon, dyeMap3dIcon, pattern3dIcon } from '../../core/icons.js';

const mode = (kind) => () => uiMode3dIcon(kind, S.outfit);
const map = (id) => () => dyeMap3dIcon(id);
const SOURCES = {
  solo: mode('solo'), online: mode('multi'), camp: mode('camp'), challenge: mode('challenge'),
  cabinet: mode('cabinet'), ach: mode('ach'), book: mode('book'), teams: mode('coop'), shield: mode('ach'), stamp: () => pattern3dIcon('star'),
  canyon: map('canyon'), turntable: map('turntable'), zipline: map('zipline'), ribbon: map('ribbon'), sponge: map('sponge'),
  // 训练营四段
  move: map('turntable'), machine: map('canyon'), paint: mode('solo'), rival: mode('challenge'),
};
const image = (src, cls) => h('img', { class: 'dye-ico' + (cls ? ' ' + cls : ''), src, alt: '', draggable: 'false' });

export const dyeIcon = (name, cls) => image((SOURCES[name] || SOURCES.solo)(), cls);
export const patternIcon = (id) => image(pattern3dIcon(id), 'dye-ico-pattern');
