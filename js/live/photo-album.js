// 原片只在拍摄会话中，小图在本机。云档的文字记录永远不冒充原图。
import { S, bus, flushSave, save } from '../core/state.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { albumLine } from '../shared/photo-festival.js';
import {
  sessionGallery, fallbackCardSvg, mergedGalleryEntries, sharePhoto, savePhotoFile,
} from './photo-laila-panel.js';
import { hasPreviousGallery, previousGallery, canReviewPrevious, localGalleryScope, prepareLocalPhotoRemoval } from './photo-local-gallery.js';

function photoModal(ui, node, options) {
  let off;
  const modal = ui.modal(node, { ...options, onClose: () => { off?.(); options.onClose?.(); } });
  off = bus.on('photoPrivacyChanged', () => {
    node.replaceChildren();
    modal.close(true);
  });
  return modal;
}

function printSource(item, previous = false) {
  const original = !previous && (item.url || sessionGallery.get(Number(item.n)));
  const size = item.width && item.height ? ' · ' + item.width + ' × ' + item.height : '';
  const name = '暖暖的方块小镇-照片' + String(item.n).padStart(3, '0');
  if (original) return { url: original, type: 'original', label: '本次原片' + size, name: name + '.jpg' };
  if (item.dataUrl) return { url: item.dataUrl, type: 'preview', label: '本机缩略图', name: name + '-缩略图.jpg' };
  return { url: fallbackCardSvg(item), type: 'record', label: '仅有旅程记录' };
}

export function inspectPhoto(ui, source, alt) {
  const close = () => panel.close();
  const content = h('div', { class: 'photo-inspect' },
    h('img', { src: source.url, alt, onclick: close }),
    h('button', { type: 'button', onclick: close }, '收起'));
  const panel = photoModal(ui, content, {
    cls: 'photo-inspect-modal', veilCls: 'photo-inspect-veil', ariaLabel: source.label,
    bare: true, skipTutorial: true,
  });
  content.querySelector('button').focus({ preventScroll: true });
  return panel;
}

function photograph(ui, item, source) {
  const image = h('img', { src: source.url, alt: '第 ' + item.n + ' 张 · ' + source.label });
  const picture = source.type === 'record' ? image :
    h('a', { href: source.url, target: '_blank', rel: 'noopener', title: '长按照片保存，点按放大',
      'aria-label': '放大查看第 ' + item.n + ' 张照片',
      onclick: e => {
        if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        inspectPhoto(ui, source, image.alt);
      } }, image);
  return h('div', { class: 'polaroid', 'data-photo-source': source.type }, picture,
    h('span', {}, source.label + ' · 第 ' + item.n + ' 张'));
}

function photoNotice(text) {
  return h('small', { role: 'status', 'data-photo-feedback': '' }, text);
}

function photoActions(source, notice) {
  if (source.type === 'record') return [];
  const { name, url } = source;
  const owner = S, scope = localGalleryScope();
  const usable = () => notice.isConnected && !notice.closest('.veil')?._closed &&
    owner === S && scope === localGalleryScope();
  const suffix = source.type === 'original' ? '原片' : '缩略图';
  const feedback = text => {
    if (!usable()) return;
    notice.textContent = text;
    notice.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const download = h('a', { class: 'btn gold sm photo-download', href: url, download: name,
    onclick: e => {
      e.preventDefault();
      if (!usable()) return;
      feedback(savePhotoFile(url, name) || '未能保存，请重试下载或长按照片保存。');
    } }, '下载' + suffix);
  const share = h('button', { type: 'button', class: 'btn alt sm', 'data-photo-share': '', onclick: async () => {
    if (share.disabled || !usable()) return;
    audio.init(); audio.sfx('click');
    share.disabled = true;
    feedback('正在打开系统分享…');
    const text = await sharePhoto(url, name);
    if (!usable()) return;
    share.disabled = false;
    feedback(text || '无法打开分享，请重试或自行下载' + suffix + '。');
  } }, '分享' + suffix);
  return [download, share];
}

function rowKeys(e) {
  const row = e.target.closest('.row');
  if (!row || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return false;
  const buttons = [...row.querySelectorAll('a.btn, button:not(:disabled)')];
  const index = buttons.indexOf(e.target.closest('a.btn, button'));
  if (index < 0 || buttons.length < 2) return false;
  e.preventDefault();
  audio.sfx('tab');
  buttons[(index + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length].focus();
  return true;
}

function caption(item) {
  const task = item.task || item.tasks?.map(t => t.name + ' +' + t.reward).join('、');
  return h('div', { class: 'photo-review-notes' },
    h('p', { class: 'photo-info-card', 'data-photo-info': '' }, item.stamp || albumLine(item)),
    task ? h('p', { class: 'photo-task-done' }, '完成任务 · ' + task) : null,
    Array.isArray(item.review) ? h('div', { class: 'photo-review', 'data-photo-review': '' },
      ...item.review.map(line => h('p', {}, line))) : null);
}

export function showPhotoResult(ui, item, opts, onAlbum) {
  const source = printSource(item);
  const notice = photoNotice(item.cached ? '退出后只在本机保留缩略图，请将原片保存到设备。' : '本机未能缓存缩略图，请现在保存原片。');
  let modal;
  const result = h('div', { class: 'photo-result', onkeydown: rowKeys },
    photograph(ui, item, source),
    h('div', { class: 'photo-result-notes' },
      h('h3', {}, '拍摄手记'),
      caption(item), notice),
    h('div', { class: 'row' }, ...photoActions(source, notice),
      h('button', { type: 'button', class: 'btn alt sm', 'data-photo-view-album': '', onclick: () => {
        audio.sfx('click'); modal.close(true); onAlbum();
      } }, '打开相册'),
      h('button', { type: 'button', class: 'btn sm', onclick: () => { audio.sfx('click'); modal.close(); } }, '继续拍')));
  modal = photoModal(ui, result, { ribbon: '刚拍的照片', cls: 'live-modal photo-result-modal', onBack: opts.onBack, backLabel: opts.backLabel });
  if (opts.focusSelector) result.querySelector(opts.focusSelector)?.focus({ preventScroll: true });
  return modal;
}

function albumCard(item, activeN, onSelect, previous) {
  const n = Number(item.n);
  const source = printSource(item, previous);
  const label = { original: '原片', preview: '缩略图', record: '仅记录' }[source.type];
  const description = item.stamp || albumLine(item);
  const pose = item.poseName || item.tone;
  const stamp = pose && !description.includes(pose) ? pose + ' · ' + description : description;
  return h('button', {
    type: 'button', class: 'photo-album-card', 'data-photo-card': String(n), 'data-photo-kind': source.type,
    'aria-label': '第 ' + n + ' 张 · ' + label + ' · ' + stamp,
    'aria-pressed': String(n === activeN), onclick: () => onSelect(n),
  }, h('img', { loading: 'lazy', src: item.dataUrl || source.url, alt: '' }),
  h('b', {}, '#' + n + ' · ' + label), h('small', {}, stamp));
}

function filmNote(type) {
  if (type === 'record') return '这里只保存拍摄信息。原片请在拍摄设备查找。';
  if (type === 'preview') return '当前只能下载小图。原片请在拍摄设备的相册或下载目录查找。';
  return '原片仅在本次游戏中可用。点图放大，长按或下载可留存。';
}

// 先确认存档能写入，再移除设备上的照片。删除小图失败时恢复原记录。
function removePhoto(item) {
  const n = Number(item.n);
  const photo = S.live?.photo;
  const old = photo?.album;
  const records = Array.isArray(old) ? old.filter(row => Number(row?.n) === n) : [];
  const removeLocal = prepareLocalPhotoRemoval(item);
  if (!removeLocal || records.length > 1) return '相册已变化或暂时无法读取，照片已保留。请重新打开相册核对。';
  const hasSummary = records.length === 1;
  if (hasSummary) {
    photo.album = old.filter(item => Number(item?.n) !== n);
    if (!flushSave()) {
      photo.album = old;
      save();
      return '进度未保存，照片已保留。请检查剩余空间后重试。';
    }
  }
  if (removeLocal()) return '';
  if (hasSummary) {
    photo.album = old;
    if (!flushSave()) {
      save();
      return '本机照片已保留，记录恢复尚未保存。请检查剩余空间。';
    }
  }
  return '本机相册暂时无法改动，照片已保留。请稍后重试。';
}

export function showPhotoAlbum(ui, selectedN, opts, latest, onRemoved) {
  const source = S, scope = localGalleryScope(), hasPrevious = hasPreviousGallery();
  const root = h('div', { class: 'photo-album-body', 'data-photo-album-modal': '' });
  const options = { ...opts };
  if (!options.onBack && ui._pendingModalBack) {
    options.onBack = ui._pendingModalBack.onBack || ui._pendingModalBack.fn;
    options.backLabel = ui._pendingModalBack.backLabel || ui._pendingModalBack.label;
    ui._pendingModalBack = null;
  }
  let current = Number(selectedN || 0), modal, previous = false;
  const entries = () => previous ? previousGallery() : mergedGalleryEntries(latest());
  const valid = () => source === S && scope === localGalleryScope() && !modal.veil._closed;
  const focused = () => root.querySelector('[data-photo-card][aria-pressed="true"]');
  const select = n => {
    if (!valid()) return;
    current = n;
    audio.sfx('tab');
    render();
    focused()?.focus({ preventScroll: true });
    focused()?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  async function reviewPrevious() {
    if (!valid()) return;
    if (previous) { previous = false; current = Number(selectedN || 0); render(); return; }
    if (!canReviewPrevious()) {
      ui.toast('旧照片没有账号标记。请退出账号，用原存档位的本机相册查看。', { life: 4800 }); return;
    }
    const yes = await ui.confirm('查看本机旧照片？',
      '这些照片保存在此设备上，无法判断拍摄人。请确认是自己的设备和照片。你可以另存缩略图，旧相册会原样保留。', '查看旧照片', { focusCancel: true });
    if (!yes || !valid() || !canReviewPrevious()) return;
    if (!previousGallery().length) { ui.toast('没有能预览的小图，原有记录仍保留在本机'); return; }
    previous = true; current = 0; render();
  }
  const remove = async (button, item, type, notice) => {
    const n = Number(item.n);
    const active = () => button.isConnected && !previous && valid() && n === current;
    if (!active()) return;
    const loss = {
      original: '移除后将无法从游戏取回原片，请先另存。相册记录和本机缩略图也会移除。',
      preview: '将移除相册记录和本机缩略图。',
      record: '将移除这条旅程记录。',
    };
    const confirmed = await ui.confirm('移除第 ' + n + ' 张照片？',
      loss[type] + '已下载到设备的文件会保留。', '移除照片', { focusCancel: true });
    if (!confirmed || !active()) return;
    const error = removePhoto(item);
    if (error) {
      notice.textContent = error;
      button.focus({ preventScroll: true });
      return;
    }
    onRemoved(n);
    render();
    (focused() || root.querySelector('button'))?.focus({ preventScroll: true });
    ui.toast('已从相册移除第 ' + n + ' 张照片');
  };
  function render() {
    const list = entries();
    const active = list.find(x => Number(x.n) === current) || list[0];
    const total = S.live?.photo?.shots || list.length;
    const head = h('div', { class: 'photo-album-head' }, h('b', {}, previous ? '旧相册' : '小镇留影'),
      h('span', {}, previous ? `本机小图 ${list.length} 张 · 只读` : '相册 ' + list.length + ' 张 · 累计拍摄 ' + total + ' 张'),
      hasPrevious && h('button', { class: 'btn alt sm', 'data-photo-previous': '', onclick: reviewPrevious }, previous ? '返回当前相册' : '本机旧照片'));
    if (!active) {
      root.replaceChildren(head, h('div', { class: 'photo-album-empty' },
        h('p', {}, '相册空着，去拍一张喜欢的风景吧。'),
        h('button', { type: 'button', class: 'btn gold sm', onclick: () => modal.close() }, '去拍一张')));
      return;
    }
    current = Number(active.n);
    const displayed = current;
    const print = printSource(active, previous);
    const notice = photoNotice(filmNote(print.type));
    const viewer = h('div', { class: 'photo-album-viewer', 'data-photo-viewer': current },
      photograph(ui, active, print), notice,
      h('div', { class: 'row' }, ...photoActions(print, notice),
        !previous && h('button', { type: 'button', class: 'btn alt sm', 'data-photo-album-delete': displayed,
          onclick: e => remove(e.currentTarget, active, print.type, notice) }, '移除')));
    const grid = h('div', { class: 'photo-album-grid', 'aria-label': '已拍照片列表' },
      ...list.map(item => albumCard(item, current, select, previous)));
    const previousScroll = root.querySelector('.photo-album-grid')?.scrollTop || 0;
    root.replaceChildren(head, h('div', { class: 'photo-album-layout' }, viewer,
      h('div', { class: 'photo-film' }, grid, caption(active))));
    grid.scrollTop = previousScroll;
  }
  render();
  modal = photoModal(ui, root, { ribbon: '小镇相册', cls: 'live-modal photo-album-modal', ...options });
  modal.veil.addEventListener('keydown', e => {
    if (rowKeys(e) || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    if (!e.target.closest('.photo-album-grid')) return;
    const list = entries();
    if (list.length < 2) return;
    e.preventDefault();
    const index = list.findIndex(item => Number(item.n) === current);
    const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
    select(Number(list[(index + step + list.length) % list.length].n));
  });
  return modal;
}
