// 调色和取景参数在预览、快门与冲印时只生成一次。
export const PHOTO_FILTERS = Object.freeze([
  { id: 'none', name: '原色', effects: [] },
  { id: 'warm', name: '暖阳', effects: [['sepia', .18], ['saturate', 1.18], ['brightness', 1.03]] },
  { id: 'cool', name: '清透', effects: [['saturate', 1.12], ['contrast', 1.04], ['hue-rotate', -6], ['brightness', 1.03]] },
  { id: 'dream', name: '柔梦', effects: [['saturate', 1.15], ['brightness', 1.05], ['contrast', .96]] },
  { id: 'peach', name: '蜜桃', effects: [['sepia', .08], ['saturate', 1.22], ['hue-rotate', -8], ['brightness', 1.04]] },
]);

export const PHOTO_FRAMING = Object.freeze([
  { name: '居中', x: .5 },
  { name: '靠左', x: 1 / 3 },
  { name: '靠右', x: 2 / 3 },
]);

export const LIGHT_LEVELS = ['偏暗', '标准', '明亮'];

export function photoTone(settings) {
  const filter = PHOTO_FILTERS[settings.filterIdx] || PHOTO_FILTERS[0];
  const effects = filter.effects.slice();
  const gain = [.86, 1, 1.16][settings.exposure] || 1;
  if (gain !== 1) effects.push(['brightness', gain]);
  if (settings.beauty) effects.push(['contrast', .98], ['saturate', 1.04]);
  const css = effects.map(([key, value]) => key + '(' + value + (key === 'hue-rotate' ? 'deg)' : ')')).join(' ');
  return { effects, css, name: filter.name };
}

// 三分构图只改变画面中心，不移动角色，也不改变支架的世界坐标。
export function photoShift(index) {
  return .5 - (PHOTO_FRAMING[index] || PHOTO_FRAMING[0]).x;
}

export function compositionHint(point) {
  if (!point) return '';
  const { x, y } = point;
  if (x < 0 || x > 1 || y < 0 || y > 1) return '画外';
  if (x < .09 || x > .91 || y < .12 || y > .88) return '靠边';
  if (Math.abs(x - .5) < .055) return '居中';
  if (Math.abs(x - 1 / 3) < .065) return '左侧三分线';
  if (Math.abs(x - 2 / 3) < .065) return '右侧三分线';
  return '入镜';
}

// 试玩档另用命名空间。旧的正常相册仍在原键下，不能整库迁移或覆盖。
export function photoGalleryKey(slot, freePlay) {
  const prefix = freePlay ? 'nikki-block-town-photo-gallery-local-free-play-v1:' : 'nikki-block-town-photo-gallery-v1:';
  return prefix + (slot || 'main');
}
