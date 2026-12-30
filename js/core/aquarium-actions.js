import { S, bus, flushSave, visitLocked } from './state.js';
import { aquariumArchiveError, inspectShoal, keptFish, fishRecipient, canSendFish } from '../shared/aquarium.js';
import { FISH } from '../shared/fish-catalog.js';

function canWrite(source, expected) {
  return source === S && source.live.aquarium===expected &&
    !visitLocked() && !globalThis.__nuannuanDecorTransaction;
}

function commit(source, before, next) {
  if (!canWrite(source,before)) return '水馆已切换，请重新进入。';
  const error = aquariumArchiveError({ live:{ aquarium:next, book:source.live.book } });
  if (error) return error;
  source.live.aquarium = next;
  if (!flushSave()) {
    if (source.live.aquarium===next) source.live.aquarium=before;
    return '保存失败，原记录还在。请检查本机空间后重试。';
  }
  bus.emit('aquariumChanged');
  return '';
}

export function saveAquariumLayout(source, expected, draft) {
  if (!Array.isArray(draft?.fish)) return '请选择水景和鱼种';
  return commit(source,expected,{ ...expected, habitat:draft.habitat, fish:[...draft.fish] });
}

// 沿用钓场唯一六字段保留位。旧记录只在明确留鱼或切换去向成功后替换。
export function keepCatch(source, expected, item, mode) {
  if (!canWrite(source,source?.live?.aquarium) || source.live.fishKeep!==expected) return false;
  const fish = FISH.find(f=>f.id===item?.fishId);
  if (!fish || !['home','gift'].includes(mode) || (mode==='gift' && !canSendFish(source))) return false;
  const day = Number.isSafeInteger(item.day) ? item.day : source.gday || 0;
  const next = {fishId:fish.id,name:fish.name,lengthCm:item.lengthCm,mode,spot:item.spot || 'dock',day};
  if (!keptFish({live:{book:source.live.book,fishKeep:next}})) return false;
  source.live.fishKeep=next;
  if (!flushSave()) {
    if (expected===undefined) delete source.live.fishKeep;
    else source.live.fishKeep=expected;
    return false;
  }
  bus.emit('aquariumChanged');
  return true;
}

export function giveCatch(source, expected, town, person) {
  const current = source?.live?.aquarium;
  const id = person?.def?.id;
  if (!canWrite(source,current) || !expected || expected!==keptFish(source) || expected.mode!=='gift') return '这条保留鱼已经变更。';
  if (!fishRecipient(source,id)) return '这位居民已经送过你鱼笺了。';
  const where = person.ch?.root?.position;
  if (town?.zone!=='town' || town.decor?.active || !town.active || !town.npcs.includes(person) ||
      !where || !(where.distanceTo(town.pos)<2.3)) return '请走到对方面前再送出。';
  const gift = { fishId:expected.fishId, lengthCm:expected.lengthCm };
  const prints = { ...current.prints, [id]:gift };
  delete source.live.fishKeep;
  const error = commit(source,current,{ ...current,prints });
  if (error) source.live.fishKeep=expected;
  return error;
}

// 只收藏第一次拍到的组合。快门和布景分别确认，失败可以从样片重试。
export function recordAquariumShot(source, expected, frame) {
  if (!canWrite(source,expected)) return {error:'水馆已切换，请重新进入。'};
  const shot = inspectShoal(frame);
  const note = shot.note && !expected.notes[shot.note] ? shot.note : '';
  const portrait = shot.portrait && !expected.portraits[shot.portrait] ? shot.portrait : '';
  if (!note && !portrait) return { shot, note, portrait };
  const next = { ...expected };
  if (note) next.notes = { ...expected.notes, [note]:shot.subjects };
  if (portrait) next.portraits = { ...expected.portraits,[portrait]:frame.layout.habitat };
  const error = commit(source, expected, next);
  return error ? { shot, error } : { shot,note,portrait };
}
