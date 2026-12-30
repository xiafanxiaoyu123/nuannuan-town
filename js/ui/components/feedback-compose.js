import { h } from '../../core/util.js';

const HEADINGS = ['位置和操作', '看到的结果', '原本期望', '出现频率'].map(label => '【' + label + '】');
const OUTLINE = HEADINGS.join('\n');

function filledLines(value) {
  return value.split('\n').map(line => line.trim()).filter(line => line && !HEADINGS.includes(line)).join('\n');
}

export function feedbackComposer() {
  const issue = h('textarea', {
    rows:2, maxLength:1000, 'data-fb-bug':'', 'aria-label':'Bug 描述',
    placeholder:'在哪一步遇到了什么问题？', oninput:update,
  });
  const idea = h('textarea', {
    rows:2, maxLength:1000, 'data-fb-suggestion':'', 'aria-label':'优化方案',
    placeholder:'你希望小镇有什么变化？', oninput:update,
  });
  let guided = false;
  const guide = h('button', { type:'button', class:'fb-outline', 'data-fb-outline':'', onclick:fill }, '分步写');
  const issueCount = h('small', {class:'num'}), ideaCount = h('small', {class:'num'});
  const element = h('div', { class:'fb-inputs' },
    h('div', { class:'fb-field' },
      h('div', { class:'fb-field-name' }, h('span', {}, '遇到的问题'), issueCount, guide), issue),
    h('label', { class:'fb-field' },
      h('span', { class:'fb-field-name' }, '改进建议', ideaCount), idea));
  update();
  return { element, read, clearSent, focus, beforeClose };

  function update() {
    issueCount.textContent = issue.value.length + '/1000';
    ideaCount.textContent = idea.value.length + '/1000';
    if (!issue.value) guided = false;
    const emptyOutline = guided && issue.value === OUTLINE;
    guide.textContent = emptyOutline ? '撤回提纲' : '分步写';
    guide.disabled = !!issue.value && !emptyOutline;
    issue.rows = issue.value.includes('\n') ? 4 : 2;
  }

  function fill() {
    if (issue.value && (!guided || issue.value !== OUTLINE)) return;
    guided = !issue.value;
    issue.value = guided ? OUTLINE : '';
    update();
    issue.focus();
    const pos = issue.value ? HEADINGS[0].length : 0;
    issue.setSelectionRange(pos, pos);
  }

  function read() {
    const bugText = guided ? filledLines(issue.value) : issue.value.trim();
    const typed = guided ? HEADINGS.reduce((value, label) => value.replaceAll(label, ''), bugText) : bugText;
    return { bugText, suggestionText:idea.value.trim(), typed:typed.trim() };
  }

  function clearSent(sent) {
    const current = read();
    if (current.bugText === sent.bugText) issue.value = '';
    if (current.suggestionText === sent.suggestionText) idea.value = '';
    update();
  }

  function focus() {
    (issue.value || !idea.value ? issue : idea).focus();
  }

  function beforeClose(ui, modal, sending) {
    if (element.dataset.discard === 'yes') return true;
    const initial = read();
    if (!initial.typed && !initial.suggestionText) return true;
    if (element.hasAttribute('data-checking')) return false;
    element.setAttribute('data-checking', '');
    const back = modal.veil._poppingBack && modal.box.querySelector('.mback');
    const note = sending ? '提交还没有回执。关闭不会撤回请求，请先核对记录再重发。' : '关闭后这里的文字会清空。想保留这份内容，可以先复制。';
    void ui.confirm('离开反馈页？', note, '确认离开', { focusCancel:true }).then(ok => {
      element.removeAttribute('data-checking');
      if (modal.veil._closed || !element.isConnected) return;
      const now = read();
      if (!ok || now.bugText !== initial.bugText || now.suggestionText !== initial.suggestionText) { focus(); return; }
      element.dataset.discard = 'yes';
      if (back) back.click();
      else modal.close();
    });
    return false;
  }
}
