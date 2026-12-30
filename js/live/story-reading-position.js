// 阅读点跟随当前档的 story 数值表。只保留章节、句序和所选回应的序号，不复制对白。
import { S, bus, flushSave, visitLocked } from '../core/state.js';
import { storyLinesFor } from '../shared/story-galgame.js';

const LIMIT = 12;
const ORDER = 'gal_recent_';
const idOf = chapter => chapter.arcId + '_' + chapter.id;
const keys = id => [ORDER + id, 'gal_line_' + id, 'gal_reply_' + id];

export function readingPosition(chapter, state = S) {
  const data = state.live?.story;
  if (!chapter?.unlocked || !data) return null;
  const [rank, line, reply] = keys(idOf(chapter));
  const order = data[rank];
  if (!Number.isSafeInteger(order) || order < 1 || order > LIMIT || !Number.isSafeInteger(data[line]) || data[line] < 1) return null;
  const index = data[line] - 1;
  const lines = storyLinesFor(chapter.arcId, chapter.chIdx, state);
  if (!lines[index]) return null;
  // 旧版本、损坏或回滚的选择不能让玩家跳过未作答的抉择。
  const answered = i => lines[i]?.choices?.[chapter.choices[i]];
  const missing = chapter.choicePoints.find(i => i < index && !answered(i));
  if (missing !== undefined) return { order, index: missing, reply: false };
  const inReply = data[reply] === chapter.choices[index] + 1 && !!answered(index)?.reply;
  return { order, index, reply: inReply };
}

function remember(data, id, step, answer) {
  // 序号仅在挂起时调整，不依赖设备时钟和手工校时。
  const older = Object.keys(data).filter(k => k.startsWith(ORDER) && k !== ORDER + id)
    .sort((a, b) => data[b] - data[a]);
  for (const [i, key] of older.entries()) {
    if (i < LIMIT - 1) data[key] = LIMIT - 1 - i;
    else for (const k of keys(key.slice(ORDER.length))) delete data[k];
  }
  const [rank, line, reply] = keys(id);
  data[rank] = LIMIT;
  data[line] = step + 1;
  if (answer == null) delete data[reply];
  else data[reply] = answer + 1;
}

export function bindStoryReading(chapter, position) {
  const source = S, id = idOf(chapter);
  const [rank, line, reply] = keys(id);
  let previous = null;
  // 借用游戏已有的切后台、答题和存档流程，翻每一句时不触发磁盘写入。
  const prepare = bus.on('beforeSave', state => {
    previous = null;
    if (state !== source || source !== S || visitLocked()) return;
    const point = position();
    if (!point || (!point.index && point.answer == null)) return;
    const data = source.live.story || {};
    const chosen = point.answer == null ? undefined : point.answer + 1;
    if (data[rank] === LIMIT && data[line] === point.index + 1 && data[reply] === chosen) return;
    previous = data;
    source.live.story = { ...data };
    remember(source.live.story, id, point.index, point.answer);
  });
  const rollback = bus.on('saveFailed', () => {
    if (source === S && previous) source.live.story = previous;
    previous = null;
  });
  return {
    save: () => source === S && !visitLocked() && flushSave(),
    complete() {
      if (source !== S || !source.live?.story) return;
      previous = null;
      for (const k of keys(id)) delete source.live.story[k];
    },
    dispose() { prepare(); rollback(); previous = null; },
  };
}
