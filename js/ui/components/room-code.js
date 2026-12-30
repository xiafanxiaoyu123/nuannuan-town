import { h } from '../../core/util.js';
import { readRoomCode } from '../../shared/room-code.js';

export function roomCodeEntry({ className, attributes, draft = '', change, enter, invalid, escape }) {
  const input = h('input', {
    type: 'text', class: className, inputmode: 'numeric', autocomplete: 'off', enterkeyhint: 'go',
    'aria-label': '输入 6 位房间码', placeholder: '6 位房间码', value: draft, ...attributes,
    oninput: update, onkeydown: keydown,
    oncompositionstart: () => input.setAttribute('data-composing', ''),
    oncompositionend: () => { input.removeAttribute('data-composing'); update(); },
  });
  function update() {
    input.removeAttribute('aria-invalid');
    change?.(input.value);
  }
  function submit() {
    if (!input.isConnected || input.disabled || input.hasAttribute('data-composing')) return;
    const code = readRoomCode(input.value);
    if (!code) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      invalid('房间码应为 6 位数字，请核对朋友发来的号码。');
      return;
    }
    input.value = code;
    update();
    enter(code);
  }
  function keydown(e) {
    if (e.isComposing || input.hasAttribute('data-composing') || e.keyCode === 229) {
      e.stopPropagation();
      return;
    }
    if (e.key === 'Escape' && !input.value && !escape) return;
    e.stopPropagation();
    if (e.key !== 'Escape' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.key === 'Enter') { submit(); return; }
    if (!input.value) { escape(input); return; }
    input.value = '';
    update();
  }
  return { input, submit };
}
