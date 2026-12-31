import { h } from '../../core/util.js';
import { parkToolLabel } from './park-tool-label.js';
import { moveNode } from '../../shared/park-tracks.js';

// 所有轨道编辑函数都返回新节点数组。撤销保留整次手势前的曲线、所选桩和对应试车结果。
const snapshot = editor => ({ nodes: editor.nodes, sel: editor.sel, tested: editor.tested });
const sameNodes = (a, b) => a === b || (a.length === b.length && a.every((node, i) =>
  node.length === b[i].length && node.every((value, j) => value === b[i][j])));

export function createTrackControls(editor) {
  const undo = [], redo = [], original = snapshot(editor);
  let group = null;
  const button = (id, label, action) => h('button', {
    type: 'button', class: 'btn alt sm', 'data-track-control': id,
    onclick: () => { if (canEdit()) action(); }
  }, label);
  const canEdit = () => editor.el?.isConnected && editor.view.editor === editor && !editor.test;
  const back = button('undo', '撤销', () => restore(undo, redo));
  const forward = button('redo', '重做', () => restore(redo, undo));
  const previous = button('previous', '上一桩', () => select(-1));
  const next = button('next', '下一桩', () => select(1));
  const number = h('output', { 'aria-live': 'polite' });
  const moves = [
    ['west', 'X −1', '向西', -1, 0], ['east', 'X +1', '向东', 1, 0],
    ['north', 'Z −1', '向北', 0, -1], ['south', 'Z +1', '向南', 0, 1],
  ].map(([id, axis, label, dx, dz]) => {
    const move = button(id, parkToolLabel(axis, label), () => shift(dx, dz));
    move.setAttribute('aria-label', label + '移动一米，' + axis);
    return move;
  });
  const panel = h('div', { class: 'park-track-controls' },
    h('div', { class: 'park-row' }, back, forward),
    h('details', { class: 'park-fine-tune' },
      h('summary', {}, '选桩与微调位置'),
      h('div', { class: 'park-row' }, previous, next),
      number,
      h('div', { class: 'park-step' }, moves)));
  function sync() {
    const [x, z] = editor.nodes[editor.sel];
    back.disabled = !undo.length || !!editor.test;
    forward.disabled = !redo.length || !!editor.test;
    previous.disabled = next.disabled = !!editor.test;
    for (const move of moves) move.disabled = editor.sel === 0 || !!editor.test;
    number.textContent = editor.sel ? editor.sel + ' 号 · X ' + x + ' · Z ' + z + ' 米' : '0 号 · 站台固定';
  }
  function end() { group = null; }
  function record(nodes, key) {
    if (sameNodes(nodes, editor.nodes)) return false;
    if (!key || key !== group) {
      undo.push(snapshot(editor));
      if (undo.length > 40) undo.shift();
    }
    group = key;
    redo.length = 0;
    return true;
  }
  function restore(from, to) {
    if (!canEdit() || !from.length) return;
    const heldFocus = panel.contains(document.activeElement);
    end();
    editor.drag = null;
    to.push(snapshot(editor));
    Object.assign(editor, from.pop());
    editor.rebuild();
    if (heldFocus && !panel.contains(document.activeElement)) {
      (to === redo ? forward : back).focus({ preventScroll: true });
    }
  }
  function select(direction) {
    end();
    editor.sel = (editor.sel + direction + editor.nodes.length) % editor.nodes.length;
    editor.rebuild(true);
  }
  function shift(dx, dz) {
    const { kind, nodes, sel } = editor;
    const [x, z] = nodes[sel];
    editor.edit(moveNode(kind, nodes, sel, x + dx, z + dz), sel);
  }
  function key(e) {
    if (!canEdit() || e.isComposing || e.altKey || (!e.ctrlKey && !e.metaKey)) return false;
    if (!['KeyZ', 'KeyY'].includes(e.code)) return false;
    if (!e.repeat) {
      if (e.code === 'KeyY' || e.shiftKey) restore(redo, undo);
      else restore(undo, redo);
    }
    return true;
  }
  function dirty() { return !sameNodes(editor.nodes, original.nodes) || editor.tested !== original.tested; }
  return { panel, sync, record, end, key, dirty };
}
