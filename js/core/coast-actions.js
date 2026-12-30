import { S, bus, flushSave, visitLocked } from './state.js';
import { coastArchiveError, coastMatch, coastSubject } from '../shared/coast-sketches.js';
import { COAST_SITES } from '../shared/coast-sites.js';
import { inkStatus } from '../shared/coast-ink.js';

function store(source,before,next) {
  if (source!==S || before!==S.live.coast || visitLocked() || globalThis.__nuannuanDecorTransaction) {
    return '小镇已切换，请重新翻开手绘册。';
  }
  const error=coastArchiveError({gday:source.gday,live:{coast:next}});
  if (error) return error;
  S.live.coast=next;
  if (!flushSave()) {
    if (source.live.coast===next) source.live.coast=before;
    return '还没存好，请检查本机空间后再试一次。';
  }
  bus.emit('coastChanged');
  return '';
}

export function atCoast(town,site) {
  const spot=Object.hasOwn(COAST_SITES,site) && COAST_SITES[site];
  return !!spot && town?.zone==='town' && !!town.pos && !town.visitMode && !town.photoOn && !town.decor?.active &&
    Math.hypot(town.pos.x-spot.door.x,town.pos.z-spot.door.z)<spot.r;
}

export function saveCoastPrint(source,before,town,study) {
  const item=coastSubject(study?.id);
  if (!item || source!==S || before!==S.live.coast || !atCoast(town,item.site) ||
      !Number.isSafeInteger(study.day) || study.day<0 || study.day>source.gday || !coastMatch(item,study.day,study.pose) ||
      !inkStatus(item.id,study.trail)?.done) return '先在现场找到它，画完所有线条。';
  const old=before.prints[item.id];
  const print={day:old?.day ?? study.day,clean:old?.clean || study.clean===true,ink:old?.ink ?? 0};
  return store(source,before,{...before,prints:{...before.prints,[item.id]:print}});
}

export function changeCoastInk(source,before,id,ink) {
  if (!coastSubject(id) || !before?.prints?.[id]) return '先完成这页画稿。';
  const print={...before.prints[id],ink};
  return store(source,before,{...before,prints:{...before.prints,[id]:print}});
}

export function chooseCoastStamp(source,before,id) {
  return store(source,before,{...before,stamp:id});
}
