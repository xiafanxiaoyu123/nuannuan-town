import { photoAlbum } from './photo-festival.js';
import {
  NUO_LAYOUTS, NUO_STICKERS, NUO_WISHES, nuoDailyPick, nuoInfo, nuoBookFor, nuoTags, nuoStory, nuoWishList,
} from './resident-slices.js';

const PAGE_LIMIT = 12;
const MARKS = { pin: { field: 'pinned', name: '置顶', max: 3 }, wall: { field: 'wall', name: '上墙', max: 6 } };
const list = value => Array.isArray(value) ? value : [];
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const failure = (reason, message) => ({ ok: false, reason, message });
const saved = message => ({ ok: true, message });
const legacyMonth = day => Number(/(?:年|-)(\d{1,2})(?:月|-)/.exec(day)?.[1]) || 1;

// 旧版只记日期。同日有多页时保留所有内容，日期标记归给当时最新的一页，首次操作再写入编号。
function readBook(box) {
  const rows = list(box.pages).filter(row => row && typeof row === 'object').slice(0, PAGE_LIMIT);
  const valid = id => typeof id === 'string' && /^p[1-9]\d{0,9}$/.test(id);
  let seq = rows.reduce((n,row) => valid(row.id) ? Math.max(n, Number(row.id.slice(1))) : n, 0);
  const used = new Set();
  const pages = rows.map(row => {
    const id = valid(row.id) && !used.has(row.id) ? row.id : 'p' + (++seq);
    used.add(id);
    return { ...row, id };
  });
  const marks = (key, cap) => {
    const ids = list(box[key]).map(tag => used.has(tag) ? tag : pages.find(p => p.day === tag)?.id);
    return [...new Set(ids.filter(Boolean))].slice(0, cap);
  };
  return { pages, seq, pinned: marks('pinned', 3), wall: marks('wall', 6) };
}

function selectedPhoto(selection, photos) {
  if (selection === null) return null;
  if (!selection) return photos[0] || null;
  return photos.find(item => item.n === selection.n && item.stamp === selection.stamp) || null;
}

const oldestFree = b => [...b.pages].reverse().find(p => !b.pinned.includes(p.id) && !b.wall.includes(p.id));
const layoutFor = id => NUO_LAYOUTS.find(v => v.id === id) || NUO_LAYOUTS[0];
const stickerFor = name => NUO_STICKERS.includes(name) ? name : NUO_STICKERS[0];

export function scrapbookView(state, box, day, counts) {
  const book = readBook(box), { pinned, wall } = book;
  const photos = photoAlbum(state).filter(item => item.n > 0);
  const selection = selectedPhoto(box.photo, photos);
  const pages = book.pages.map(page => ({
    ...page, pinned: pinned.includes(page.id), onWall: wall.includes(page.id),
    layout: layoutFor(page.layout).id, sticker: stickerFor(page.sticker),
    tags: nuoTags(page), book: nuoBookFor(legacyMonth(page.day)),
    linked: photos.some(p => p.stamp === page.cover && (!page.photoN || p.n === page.photoN)),
  }));
  const pick = nuoDailyPick(counts);
  return {
    kind: 'scrap', day, layouts: NUO_LAYOUTS, stickers: NUO_STICKERS, pinned, wall,
    layout: layoutFor(box.layout).id, sticker: stickerFor(box.sticker), title: text(box.title, 16),
    pages, pick, photos, cover: selection?.stamp || '', photoN: selection?.n || 0,
    photoLost: !!box.photo && !selection, autoCover: box.photo === undefined,
    wishes: nuoWishList(list(box.wishes)), story: nuoStory(pages.length),
    limit: PAGE_LIMIT, retiring: pages.length >= PAGE_LIMIT ? oldestFree(book) : null,
  };
}

function markPage(box, action) {
  const book = readBook(box);
  const page = book.pages.find(p => action.id ? p.id === action.id : p.day === action.day);
  if (!page) return failure('missing', '这页已经不在剪报册里了，请重新选择。');
  const { field, name, max } = MARKS[action.type], ids = book[field];
  const adding = !ids.includes(page.id);
  if (adding && ids.length >= max) return failure('full', name + '最多 ' + max + ' 页，请先取下一页。');
  box.pages = book.pages;
  box.pinned = book.pinned;
  box.wall = book.wall;
  box[field] = adding ? [page.id, ...ids] : ids.filter(id => id !== page.id);
  return saved((adding ? '已' : '已取消') + name + '《' + page.title + '》');
}

function addPage(box, action, view) {
  const item = view.pick.find(v => v.id === action.event && v.text === action.text);
  if (!item || action.day !== view.day) return failure('stale', '今天的记录有变化，请从新清单里选一件小事。');
  const { day, layout, sticker, title, cover, photoN } = view;
  const book = readBook(box);
  const page = {
    id: 'p' + (book.seq + 1), day, layout, sticker, title: title || '今天的一页',
    zone: 'daily', event: item.id, text: item.text, cover, photoN,
    info: nuoInfo({ day, zone: 'daily', event: item.id }),
  };
  const match = p => ['day', 'event', 'text', 'title', 'layout', 'sticker', 'cover', 'photoN'].every(k => p[k] === page[k]);
  if (book.pages.some(match)) return failure('duplicate', '这一页已经贴好了。换件小事或换张贴纸再来吧。');
  if (book.pages.length >= PAGE_LIMIT) {
    const oldest = oldestFree(book);
    if (!oldest || action.replace !== oldest.id) return failure('confirm', '剪报册满了，请确认要替换的旧页。');
    book.pages.splice(book.pages.indexOf(oldest), 1);
  }
  box.pages = [page, ...book.pages];
  box.pinned = book.pinned;
  box.wall = book.wall;
  return saved('已贴好《' + page.title + '》');
}

export function editScrapbook(box, action, view) {
  const { type, id } = action;
  if (type === 'pin' || type === 'wall') return markPage(box, action);
  if (type === 'page') return addPage(box, action, view);
  if (type === 'title') { box.title = text(action.value, 16); return saved('标题已保存'); }
  if (type === 'sticker' && NUO_STICKERS.includes(id)) { box.sticker = id; return saved('已贴上' + id); }
  if (type === 'layout' && layoutFor(id).id === id) { box.layout = id; return saved('版式已保存'); }
  if (type === 'photo') {
    if (id === 'latest') { delete box.photo; return saved('跟随相册最新一张'); }
    if (!id) { box.photo = null; return saved('这一页只用贴纸和文字'); }
    const hit = view.photos.find(p => p.n === id && p.stamp === action.stamp);
    if (!hit) return failure('missing', '这张照片已经移出相册，请重新选择。');
    box.photo = { n: hit.n, stamp: hit.stamp };
    return saved('已选照片 ' + hit.n);
  }
  if (type === 'wish') {
    const wish = NUO_WISHES.find(w => w.id === id);
    if (!wish) return failure('wish', '没有这条观察愿望。');
    const wishes = new Set(list(box.wishes));
    if (wishes.has(id)) return saved('这条愿望已经在清单里了。');
    box.wishes = [id, ...wishes].slice(0, 3);
    return saved(`记下愿望「${wish.name}」。${wish.hint}`);
  }
  return failure('action', '请从剪报册里选择操作。');
}
