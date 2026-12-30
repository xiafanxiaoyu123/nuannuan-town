import { h, dragScroll } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { click, navigateButtonGrid } from '../components/actions.js';
import { sendDraft } from './session.js';

const deferred = new WeakSet();

export function deferTyping(host, redraw) {
  const typing = host.querySelector('[data-chat-composing]');
  if (!typing) return false;
  if (!deferred.has(typing)) {
    deferred.add(typing);
    typing.addEventListener('compositionend', () => { deferred.delete(typing); redraw(); }, { once: true });
  }
  return true;
}

export function chatComposer(options) {
  const { chat, current, refresh, send, escape, target, stickers, phrases, inputAttr, sendAttr, quickAttr, extra } = options;
  const max = chat.kind === 'friend' ? 120 : 80;
  const counter = h('output', { class: 'ig-count', 'aria-hidden': 'true' });
  const notice = h('span', { class: 'ig-chat-notice', role: 'status', 'aria-live': 'polite' });
  const input = h('input', {
    type: 'text', class: 'ig-chat-input', [inputAttr]: '', maxLength: max, value: chat.draft,
    placeholder: options.placeholder, 'aria-label': target + '，最多 ' + max + ' 字', autocomplete: 'off',
    onkeydown: keydown, oninput: update,
    oncompositionstart: () => input.setAttribute('data-chat-composing', ''),
    oncompositionend: () => { input.removeAttribute('data-chat-composing'); update(); },
  });
  const submit = h('button', { class: 'ig-chat-send', [sendAttr]: '', 'aria-label': target, onclick: click(deliver) });
  const quicks = h('div', { class: 'ig-chat-quicks', 'aria-label': '快捷语和贴纸，点选后确认发送',
    onkeydown: navigateButtonGrid }, extra,
    phrases.map(text => h('button', { class: 'ig-quick-chip', [quickAttr]: text, onclick: click(() => fill(text)) }, text)),
    stickers.map(item => h('button', { class: 'ig-quick-chip sticker-chip', 'data-chat-sticker': item.code,
      onclick: click(() => fill(item.code)) }, item.icon, ' ', item.label)));
  dragScroll(quicks);
  const form = h('div', { class: 'ig-chat-form' }, h('div', { class: 'ig-input-wrap' }, input, counter, notice), submit);

  function sync() {
    input.readOnly = chat.pending;
    submit.disabled = chat.pending || !chat.draft.trim() || !!options.blocked;
    submit.textContent = chat.pending ? '发送中' : options.submitLabel || '发送';
    counter.textContent = chat.draft.length + '/' + max;
    notice.textContent = chat.problem || '';
    input.setAttribute('aria-invalid', String(!!chat.problem));
  }

  function active() {
    return input.isConnected && !chat.retired && current();
  }

  function update() {
    if (!active() || chat.pending) return;
    chat.draft = input.value;
    chat.problem = '';
    sync();
  }

  function fill(text) {
    if (!active() || chat.pending) return;
    const next = input.value ? input.value + ' ' + text : text;
    if (next.length > max) {
      notice.textContent = '字数不够，请先调整草稿。';
      return;
    }
    input.value = next;
    update();
    if (matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
  }

  async function deliver() {
    if (!active()) { refresh(); return; }
    if (chat.pending || options.blocked) return;
    if (input.value !== chat.draft) update();
    const result = sendDraft(chat, send);
    sync();
    await result;
    if (!current()) return;
    if (input.isConnected) input.value = chat.draft;
    refresh();
  }

  function keydown(e) {
    e.stopPropagation();
    if (e.isComposing || input.hasAttribute('data-chat-composing') || e.keyCode === 229) return;
    if (!['Enter', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Enter') { void deliver(); return; }
    if (!input.value || chat.pending) { escape(); return; }
    input.value = '';
    update();
    audio.sfx('tab');
  }

  sync();
  return { input, quicks, form };
}
