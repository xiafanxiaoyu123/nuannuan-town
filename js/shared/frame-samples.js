// 记录只接受认识的场景代号。自定义标题、地图名称和任意对象不会进入报告。
const sceneNames = Object.freeze({
  town: '小镇', home: '家园', house: '室内', build: '建造岛', nhome: '居民家',
  wardrobe: '衣橱', cafe: '咖啡屋', flower: '花店', tailor: '裁缝铺', bakery: '面包房',
  bistro: '料理屋', fish: '钓场', aquarium: '水馆', dye: '染坊', park: '游乐园', unknown: '其他场景',
});
const viewKinds = new Map([
  ['Town', 'town'], ['Wardrobe', 'wardrobe'], ['DyeGame', 'dye'], ['ParkView', 'park'],
  ['FishDeckGame', 'fish'], ['BakeryDecorGame', 'bakery'], ['FlowerPackGame', 'flower'],
]);
export const frameSceneName = id => Object.hasOwn(sceneNames, id) ? sceneNames[id] : sceneNames.unknown;
export function frameScene(view) {
  for (const key of [view?.zone, view?.id]) {
    if (typeof key === 'string' && Object.hasOwn(sceneNames, key)) return key;
  }
  if (view?.sightings && view?.feed && view?.snapshot) return 'aquarium';
  if (view?.parkStick) return 'park';
  if (view && view.game?.wardrobe === view) return 'wardrobe';
  return viewKinds.get(view?.constructor?.name) || 'unknown';
}

export const roundMetric = n => Math.round(n * 100) / 100;
// 沿用开发诊断的分位数口径。计算完整场景时直接合并帧间隔，不对各秒的 P95 取平均。
export function frameMetrics(deltas, seconds) {
  const times = [...deltas].sort((a, b) => a - b);
  const frames = times.length;
  const slowFrames = times.filter(t => t > 50).length;
  return {
    frames, averageFps: seconds > 0 ? roundMetric(frames / seconds) : 0,
    frameP95Ms: roundMetric(times[Math.floor(frames * .95)] || 0),
    frameP99Ms: roundMetric(times[Math.floor(frames * .99)] || 0),
    longestFrameMs: roundMetric(times.at(-1) || 0),
    slowFrames, slowFramePct: frames ? roundMetric(100 * slowFrames / frames) : 0,
    over100Ms: times.filter(t => t > 100).length,
  };
}

export function addFrameGroup(groups, sample, deltas, seconds) {
  const { scene, context, activeFrameLimit, quality } = sample;
  const id = [scene, context, activeFrameLimit, quality].join('/');
  if (!groups.has(id)) groups.set(id, {
    scene, context, activeFrameLimit, quality, deltas: [], seconds: 0,
    longestFrameMs: 0, worstAtSeconds: 0, peakTextures: 0, peakGeometries: 0,
  });
  const group = groups.get(id);
  group.seconds += seconds;
  for (const delta of deltas) group.deltas.push(delta);
  group.peakTextures = Math.max(group.peakTextures, sample.textures);
  group.peakGeometries = Math.max(group.peakGeometries, sample.geometries);
  if (sample.longestFrameMs > group.longestFrameMs) {
    group.longestFrameMs = sample.longestFrameMs;
    group.worstAtSeconds = sample.worstAtSeconds;
  }
}

export function summarizeFrames(groups, visibleSeconds, samples) {
  const all = [];
  const scenes = Array.from(groups.values(), ({ deltas, seconds, ...group }) => {
    for (const dt of deltas) all.push(dt);
    return { ...group, seconds: roundMetric(seconds), ...frameMetrics(deltas, seconds) };
  });
  scenes.sort((a, b) => b.longestFrameMs - a.longestFrameMs);
  return { ...frameMetrics(all, visibleSeconds), samples, scenes };
}
