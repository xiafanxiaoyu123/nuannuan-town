// 不写入试听和即兴演奏。覆盖已有作品时，弹窗所见版本和当前槽位必须相同。
import { S, save, flushSave, visitLocked, bus } from './state.js';
import { ECHOES, bandVoices, scoreError } from '../shared/band-music.js';

const canEdit = source => source === S && !visitLocked() && !globalThis.__nuannuanDecorTransaction;

export function saveScore(source, slot, expected, score) {
  if (!canEdit(source)) return '请先回到自己的小镇';
  const book = S.live.bandstand;
  if (!Number.isInteger(slot) || slot < 0 || slot >= book.scores.length || book.scores[slot] !== expected) return '乐谱夹有变化，请重新选择';
  const error = scoreError(score, bandVoices(source));
  if (error) return error;
  const next = { theme:score.theme, tempo:score.tempo, lanes:score.lanes.slice() };
  book.scores[slot] = next;
  // 覆盖是明确的保存动作，写入失败时只退回这一格，仍可用编辑台里的草稿重试。
  if (!flushSave()) {
    if (book.scores[slot] === next) book.scores[slot] = expected;
    return '收藏未写入，原曲和草稿都还在。请检查存储空间后重试。';
  }
  bus.emit('bandScore', slot);
  return '';
}

export function finishEcho(source, index, answer) {
  if (!canEdit(source) || !Number.isInteger(index) || !ECHOES[index] || ECHOES[index].line !== answer) return false;
  const book = S.live.bandstand;
  if (book.echo < index) return false;
  if (book.echo === index) {
    book.echo++;
    save();
  }
  return true;
}
