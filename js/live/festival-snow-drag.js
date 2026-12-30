import { dragRoll } from './festival-winter.js';

// 一次水平拖动只提交一次。预览与真实落点走同一条规则，换步、失焦或系统取消都放弃本次拖动。
export function snowDrag(body, current, send) {
  let gesture;
  function cancel(event) {
    if (!gesture || (event?.pointerId != null && event.pointerId !== gesture.pointer)) return;
    const { surface, pointer } = gesture;
    gesture = null;
    delete surface.dataset.snowPreview;
    if (body.hasPointerCapture?.(pointer)) body.releasePointerCapture(pointer);
  }
  function begin(event) {
    if (gesture || event.button !== 0 || !event.isPrimary) return;
    const surface = event.target.closest('.fw-rolling, .fa-3d > canvas')?.closest('.fw-rolling, .fa-3d');
    const ball = surface && current();
    if (!ball) return;
    event.preventDefault();
    body.setPointerCapture(event.pointerId);
    gesture = { surface, pointer: event.pointerId, x: event.clientX, y: event.clientY, ball };
    surface.dataset.snowPreview = '右拖滚大 · 左拖修整';
  }
  function offset(event) {
    const dx = event.clientX - gesture.x;
    return Math.abs(dx) >= 6 && Math.abs(dx) > Math.abs(event.clientY - gesture.y) ? dx : 0;
  }
  function preview(event) {
    if (event.pointerId !== gesture?.pointer) return;
    const from = gesture.ball.size;
    gesture.surface.dataset.snowPreview = from + ' → ' + dragRoll(from, offset(event));
  }
  function finish(event) {
    if (event.pointerId !== gesture?.pointer) return;
    const delta = offset(event), same = current() === gesture.ball;
    cancel(event);
    if (same && delta) send({ type: 'drag', delta });
  }
  body.addEventListener('pointerdown', begin);
  body.addEventListener('pointermove', preview);
  body.addEventListener('pointerup', finish);
  body.addEventListener('pointercancel', cancel);
  body.addEventListener('lostpointercapture', cancel);
  return cancel;
}
