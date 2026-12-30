// 局域网两步配对 · 共用 UI：房主出配对码① → 朋友粘贴后回传配对码② → 房主粘贴完成。
// 三个联机入口（做客/染坊/商店）共用，避免三份复制粘贴逻辑；只操作本机剪贴板，不碰网络。
import { h } from '../core/util.js';
import { feel } from '../core/kernel.js';
import { LanLink } from './lan-link.js';

const COPY_FALLBACK = (el) => {
  el.removeAttribute('readonly');
  el.focus();
  el.select();
  try {
    document.execCommand('copy');
    return true;
  } catch {
    return false;
  } finally {
    el.setAttribute('readonly', '');
  }
};

export function lanPairingView({ role, onConnected, onStatus = () => {}, labels = {} } = {}) {
  const text = {
    offerLabel: labels.offerLabel || (role === 'host' ? '配对码①（发给同一 WiFi / 热点下的朋友）' : '配对码②（发回给房主）'),
    answerLabel: labels.answerLabel || (role === 'host' ? '粘贴朋友回传的配对码②' : '粘贴房主的配对码①'),
    generating: labels.generating || '正在生成配对码（约 1-2 秒）…',
    sendMine: labels.sendMine || '把上面整段配对码发给对方',
    connected: labels.connected || '已连上同一 WiFi 的朋友！',
  };
  let link = null;
  let connected = false;
  const status = h('p', { class: 'fine bento-stat-bar', 'data-lan-pair-status': '', role: 'status', 'aria-live': 'polite' }, text.generating);
  const mine = h('textarea', { class: 'member-shop-pair-box', readonly: '', rows: 4, 'aria-label': text.offerLabel, spellcheck: 'false' });
  const mineLabel = h('p', { class: 'fine' }, text.offerLabel);
  const copyBtn = h('button', {
    type: 'button',
    class: 'btn alt sm bento-tile',
    onclick: async () => {
      mine.value = mine.value.trim();
      if (!mine.value) {
        onStatus('还没有可复制的配对码');
        return;
      }
      try {
        if (!navigator.clipboard?.writeText) throw new Error('clipboard-unavailable');
        await navigator.clipboard.writeText(mine.value);
        feel.cue('collect_pop', { el: copyBtn });
        onStatus('配对码已复制，发给对方吧');
      } catch {
        const copied = COPY_FALLBACK(mine);
        if (copied) feel.cue('collect_pop', { el: copyBtn });
        onStatus(copied ? '配对码已复制，发给对方吧' : '已选中配对码，请手动复制');
      }
    },
  }, '复制配对码');
  const theirs = h('textarea', {
    class: 'member-shop-pair-box',
    rows: 4,
    'aria-label': text.answerLabel,
    spellcheck: 'false',
    hidden: role === 'guest',
    onkeydown: (e) => {
      if (e.key === 'Escape' && theirs.value) {
        e.preventDefault();
        e.stopPropagation();
        theirs.value = '';
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        (role === 'host' ? finish : acceptBtn).click();
      }
    },
  });
  const theirsLabel = h('p', { class: 'fine', hidden: role === 'guest' }, text.answerLabel);
  const finish = h('button', {
    type: 'button',
    class: 'btn sm bento-tile',
    hidden: role === 'guest',
    onclick: async () => {
      finish.disabled = true;
      try {
        await link.acceptAnswerCode(theirs.value);
        feel.cue('ui_confirm', { el: finish });
        onStatus(text.connected);
      } catch (e) {
        finish.disabled = false;
        onStatus(e.message || '配对失败，请重试');
      }
    },
  }, '完成配对');
  const acceptBtn = h('button', {
    type: 'button',
    class: 'btn sm bento-tile',
    hidden: role !== 'guest',
    onclick: async () => {
      acceptBtn.disabled = true;
      try {
        const answer = await link.acceptOffer(theirs.value);
        mine.value = answer;
        mine.hidden = mineLabel.hidden = copyBtn.hidden = false;
        mineLabel.textContent = text.offerLabel;
        status.textContent = '把配对码②发回给房主；TA 粘贴完成配对后这里会自动进入。';
        finish.hidden = false;
        finish.disabled = true;
        feel.cue('collect_pop', { el: acceptBtn });
      } catch (e) {
        acceptBtn.disabled = false;
        onStatus(e.message || '配对码无效，请核对后重试');
      }
    },
  }, '生成回传配对码②');

  const start = async () => {
    if (link) {
      try { void link.close(); } catch { /* ignore */ }
    }
    link = new LanLink({ role });
    link.on('open', () => {
      if (connected) return;
      connected = true;
      feel.cue('ui_confirm', { el });
      status.textContent = text.connected;
      mine.hidden = mineLabel.hidden = theirs.hidden = theirsLabel.hidden = finish.hidden = copyBtn.hidden = acceptBtn.hidden = true;
      onStatus(text.connected);
      onConnected(link);
    });
    link.on('close', () => { if (!connected) onStatus('连接已断开，请重新配对'); });
    link.on('error', () => { if (!connected) onStatus('连接出错，请重新配对'); });
    if (role === 'host') {
      try {
        mine.value = await link.createOffer();
        status.textContent = text.sendMine;
      } catch (e) {
        onStatus(e.message || '配对码生成失败，请重试');
      }
    } else {
      theirs.hidden = theirsLabel.hidden = acceptBtn.hidden = false;
      status.textContent = '粘贴房主发来的配对码①，生成回传码②后发给房主。';
    }
  };

  // 朋友那边在生成配对码②之前不显示空白的回传框
  if (role === 'guest') mine.hidden = mineLabel.hidden = copyBtn.hidden = true;
  const el = h('div', { class: 'member-shop-pair bento-row-card', 'data-lan-pair': role },
    status,
    // 同一个节点只能挂一处：房主先出码①再收码②，朋友先收码①再出码②
    role === 'host'
      ? h('div', {}, mineLabel, mine, h('div', { class: 'row' }, copyBtn), theirsLabel, theirs, h('div', { class: 'row' }, finish))
      : h('div', {}, theirsLabel, theirs, acceptBtn, mineLabel, mine, h('div', { class: 'row' }, copyBtn)));
  return { el, start, cancel: () => link?.close(), linkRef: () => link };
}
