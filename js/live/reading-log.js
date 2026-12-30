import { S, flushSave } from '../core/state.js';
import { h } from '../core/util.js';
import * as SHELF_API from '../shared/book-shelf.js';

function preview(ui, entries, incoming, clearSlot, apply) {
  const clearing = incoming === null;
  let target = clearSlot;
  const summary = h('p', { role: 'status', 'data-book-log-preview': '' });
  const cancel = h('button', { type: 'button', class: 'btn alt', 'data-book-log-cancel': '',
    onclick: () => dialog.close() }, '取消');
  const confirm = h('button', { type: 'button', class: 'btn', 'data-book-log-confirm': '',
    disabled: !clearing, onclick: () => {
      if (dialog.veil._closed || target === null) return;
      dialog.close();
      apply(target);
    },
  }, clearing ? '确认清空' : '确认替换');
  const choices = clearing ? [] : entries.map((entry, i) =>
    h('button', { type: 'button', class: 'btn alt', 'data-book-log-pick': i,
      'aria-pressed': 'false', onclick: () => select(i),
    }, '第 ' + (i + 1) + ' 条 · ' + (entry?.title || '旧记录')));
  function select(slot) {
    target = slot;
    choices.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === target)));
    const title = entries[slot]?.title || '旧记录';
    summary.textContent = clearing ? '清空第 ' + (slot + 1) + ' 条「' + title + '」？'
      : '把「' + title + '」换成「' + incoming.title + '」';
    confirm.disabled = false;
  }
  if (clearing) select(clearSlot);
  else summary.textContent = '选择一条换成「' + incoming.title + '」';
  const panel = h('div', { class: 'bs-log-editor', 'data-book-log-editor': '' },
    summary, h('div', { class: 'bs-log-options' }, ...choices),
    h('p', { class: 'fine' }, '只改选中的一条。原来的发现和线索都会保留。'),
    h('div', { class: 'bs-log-actions' }, cancel, confirm));
  const dialog = ui.modal(panel, { ribbon: clearing ? '清空读书记的一条' : '读书记 · 三格已满' });
  cancel.focus({ preventScroll: true });
}

export function readingLogEditor(ui, root, render, slots, entries) {
  const source = S, book = S.live.book;
  function commit(slot, index) {
    if (root.isConnected === false || root.closest?.('.veil')?._closed) return;
    if (source !== S || book !== S.live.book) {
      ui.toast?.('进度已切换，请重新打开书架');
      return;
    }
    const now = SHELF_API.readingLog(S);
    if (slots.some((value, i) => value !== now[i])) {
      ui.toast?.('读书记有了变化，请重新选择');
      render();
      return;
    }
    const previous = book.log && { ...book.log };
    const result = SHELF_API.setLogSlot(S, slot, index);
    if (!result.ok) return ui.toast?.(result.message);
    if (!flushSave()) {
      if (previous) book.log = previous;
      else delete book.log;
      ui.toast?.('读书记未保存，原来的内容还在。请稍后重试。');
      return;
    }
    ui.toast?.(index === null ? result.message : '已把「' + SHELF_API.findingByIndex(index).title + '」记入第 ' + (slot + 1) + ' 格');
    render();
    const focus = index === null ? '[data-book-sec="我的海湾读书记"]' : '[data-book-log-add="' + index + '"]';
    root.querySelector?.(focus)?.focus?.({ preventScroll: true });
  }
  function addButton(finding, index) {
    const written = slots.indexOf(index), empty = slots.indexOf(null);
    const text = written >= 0 ? '已记入第 ' + (written + 1) + ' 格' : empty >= 0 ? '记入读书记' : '选择替换';
    return h('button', { class: 'btn alt sm', type: 'button', 'data-book-log-add': index,
      'aria-label': finding.title + ' · ' + text, 'aria-disabled': String(written >= 0),
      onclick: () => {
        if (written >= 0) return;
        if (empty >= 0) commit(empty, index);
        else preview(ui, entries, finding, null, slot => commit(slot, index));
      },
    }, text);
  }
  function clearButton(slot) {
    return h('button', { class: 'btn alt sm', type: 'button', 'data-book-log-clear': slot,
      'aria-label': '清空读书记第 ' + (slot + 1) + ' 格',
      onclick: () => preview(ui, entries, null, slot, target => commit(target, null)),
    }, '清空');
  }
  return { addButton, clearButton };
}
