import { h } from '../core/util.js';
import { nuoCard } from '../shared/resident-slices.js';
import { loadGallery } from './photo-local-gallery.js';
import { scrapPreview, stickerArt } from './resident-page-parts.js';

function titleField(s, draft, saveTitle, isCurrent) {
  const display = input => {
    const label = input.closest('[data-slice]')?.querySelector('.res-scrap-text b');
    if (label) label.textContent = input.value.trim() || '今天的一页';
  };
  const commit = input => {
    if (!isCurrent() || !input.isConnected || draft.composing) return;
    if (input.value.trim() !== draft.saved && !saveTitle(input.value)) return;
    draft.saved = input.value.trim();
    draft.title = null;
    display(input);
  };
  const key = event => {
    if (event.isComposing || draft.composing || event.keyCode === 229) return;
    const input = event.currentTarget;
    if (event.key === 'Enter') { event.preventDefault(); commit(input); }
    if (event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation();
    draft.title = null; input.value = draft.saved; display(input); input.blur();
  };
  draft.saved = s.title;
  return h('input', {
    type: 'text', class: 'res-slice-input', 'data-nuo-title': '', 'aria-label': '剪报标题',
    maxlength: 16, value: draft.title ?? s.title, placeholder: '给这一页起个标题',
    oncompositionstart: () => { draft.composing = true; },
    oncompositionend: e => { draft.composing = false; draft.title = e.target.value; display(e.target); },
    oninput: e => { draft.title = e.target.value; display(e.target); },
    onchange: e => commit(e.target), onblur: e => commit(e.target), onkeydown: key,
  });
}

function photoField(s, act, isCurrent) {
  const option = (value, label, selected) => h('option', { value, selected }, label);
  const rows = s.photos.map(p => option(String(p.n), '第 ' + p.n + ' 张 · ' + p.stamp, !s.autoCover && p.n === s.photoN));
  const choose = e => {
    if (!isCurrent() || !e.target.isConnected) return;
    const value = e.target.value;
    const id = value === 'latest' ? value : Number(value);
    act({ type: 'photo', id, stamp: s.photos.find(p => p.n === id)?.stamp });
  };
  return h('select', { class: 'res-slice-input', 'data-nuo-cover-choice': '', 'aria-label': '剪报配图', onchange: choose },
    option('latest', '使用相册最新一张', s.autoCover), option('0', '只用插画和贴纸', !s.autoCover && !s.photoN), ...rows);
}

function history(s, { act, click, toast, isCurrent }) {
  if (!s.pages.length) return null;
  const order = p => p.pinned ? s.pinned.indexOf(p.id) : s.pinned.length;
  const pages = [...s.pages].sort((a,b) => order(a) - order(b));
  const copy = async page => {
    const text = nuoCard(page);
    try { await navigator.clipboard.writeText(text); if (isCurrent()) toast('已复制这页的文字和题签'); }
    catch { if (isCurrent()) toast('暂时无法复制，请查看剪报原文。'); }
  };
  const mark = (page, type, active, title) => h('button', {
    type: 'button', class: 'btn alt sm', ['data-nuo-' + type]: page.id, 'aria-pressed': String(active),
    onclick: click(() => act({ type, id: page.id })),
  }, title);
  const row = page => h('article', { class: 'res-slice-page bento-row-card', 'data-nuo-page': page.id },
    h('div', { class: 'res-paper-head' }, stickerArt(page.sticker), h('b', {}, page.day + ' · ' + page.title)),
    h('p', {}, page.text),
    page.cover && h('p', { class: 'fine' }, (page.linked ? '相册题签 · ' : '原照片已移出，保留题签 · ') + page.cover),
    h('div', { class: 'row' }, h('span', { class: 'chip' }, page.book.name),
      h('span', { class: 'chip' }, s.layouts.find(item => item.id === page.layout).name),
      ...page.tags.map(tag => h('span', { class: 'chip' }, tag))),
    h('div', { class: 'row' }, mark(page, 'pin', page.pinned, page.pinned ? '取消置顶' : '置顶'),
      mark(page, 'wall', page.onWall, page.onWall ? '从墙上取下' : '摆上墙'),
      h('button', { type: 'button', class: 'btn alt sm', 'data-nuo-copy': page.id, onclick: click(() => copy(page)) }, '复制这页文字')));
  return h('details', { class: 'res-history res-slice-pages bento-row-card', 'data-nuo-pages': '' },
    h('summary', {}, `全部剪报（${pages.length}）· 已上墙 ${s.wall.length}/6`), pages.map(row));
}

function today(s, { draft, act, click, render }) {
  const pending = draft.pending;
  const place = item => {
    if (draft.composing) return;
    if (draft.title !== null && !context.saveTitle(draft.title)) return;
    draft.title = null;
    if (!s.retiring) { act({ type: 'page', day: s.day, event: item.id, text: item.text }); return; }
    draft.pending = { day: s.day, event: item.id, text: item.text, replace: s.retiring.id };
    render();
  };
  if (pending && s.retiring) {
    const cancel = () => { draft.pending = null; render(); };
    const confirm = () => { draft.pending = null; act({ type: 'page', ...pending }); };
    return h('div', { class: 'res-slice-list', 'data-nuo-confirm': '', role: 'group', 'aria-label': '确认替换剪报' },
      h('p', { role: 'status' }, `剪报册已满。要用「${pending.text}」替换 ${s.retiring.day}《${s.retiring.title}》吗？置顶和上墙页都会保留。`),
      h('div', { class: 'row' },
        h('button', { class: 'btn alt sm', 'data-nuo-cancel': '', onclick: click(cancel) }, '保留旧页'),
        h('button', { class: 'btn sm', 'data-nuo-replace': '', onclick: click(confirm) }, '确认换页')));
  }
  return h('div', { class: 'res-slice-list bento-row-card', 'data-nuo-pick': '' },
    h('b', {}, '选一件今天的小事贴上去'),
    s.pick.length ? s.pick.map(item => h('button', {
      type: 'button', class: 'btn alt sm bento-tile', 'data-nuo-event': item.id, onclick: click(() => place(item)),
    }, item.text)) : h('p', { class: 'fine' }, '今天还没有小事。浇一次水、收获、钓鱼、拍照或打工后再回来吧。'));
}

export function residentScrapbook(s, context) {
  const { draft, card, picker, click, act, saveTitle, isCurrent } = context;
  const preview = s.photoN && loadGallery().find(p => Number(p.n) === s.photoN && p.stamp === s.cover)?.dataUrl;
  const caption = s.photoLost ? '选中的照片已移出相册，可以重新选一张。'
    : s.cover ? (preview ? '本机缩略图 · ' : '仅有照片题签 · ') + s.cover : '可以用插画和贴纸单独做一页。';
  return card('剪报与相册', `已贴 ${s.pages.length}/${s.limit} 页 · 置顶 ${s.pinned.length}/3`,
    picker('版式', s.layouts, s.layout, 'layout'),
    picker('贴纸', s.stickers, s.sticker, 'sticker'),
    h('div', { class: 'res-slice-row res-scrap-inputs' },
      titleField(s, draft, saveTitle, isCurrent), photoField(s, act, isCurrent)),
    scrapPreview({ ...s, title: draft.title ?? s.title }, preview),
    h('p', { class: 'fine', 'data-nuo-cover': '' }, caption),
    today(s, context), history(s, context),
    h('p', { class: 'res-note' }, s.story),
    h('div', { class: 'res-slice-row bento-row-card' }, h('b', {}, '观察愿望'),
      h('div', { class: 'row' }, s.wishes.map(wish => h('button', {
        type: 'button', class: 'btn alt sm bento-tile', 'data-nuo-wish': wish.id, 'aria-pressed': String(wish.found),
        onclick: click(() => act({ type: 'wish', id: wish.id })),
      }, wish.name + (wish.found ? ' ✓' : ''))))));
}
