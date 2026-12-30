// 每个弹窗自有改织稿，关闭即释放。只有用户明确印用或放进展台才进入既有存档。
import { h } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { PALETTE, COLOR_NAMES, THUMB } from '../../shared/dye.js';
import { patternFabric, tintFabric, paintFabric } from '../../shared/dye-fabric.js';
import { clothCanvas, paintClothCanvas } from '../../games/dye/dye-art.js';

const TABS = [['pattern', '拼花'], ['tint', '套色'], ['draw', '点绘'], ['original', '原作']];
const TILES = [['repeat', '四方连'], ['reflect', '对花'], ['brick', '错行'], ['border', '金边']];
const COLORS = [['morning_pink', '朝露粉霞'], ['star_glaze', '星海琉璃'], ['summer_sky', '盛夏晴空']];
const { cols: W, rows: H } = THUMB;
const scale = 18;

function button(label, attrs) {
  return h('button', { type: 'button', class: 'dye-fabric-tool', ...attrs }, label);
}

function drawingSurface(canvas, editor) {
  let pointer = null, last = 0, start = '', cell = null;
  const cellAt = e => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / rect.width * W);
    const z = Math.floor((e.clientY - rect.top) / rect.height * H);
    return x < 0 || x >= W || z < 0 || z >= H ? null : z * W + x;
  };
  const draw = e => {
    const index = cellAt(e);
    if (index !== null) editor.stroke(last ?? index, index);
    last = index;
  };
  const end = e => {
    if (pointer !== e.pointerId) return;
    if (e.type === 'pointerup') draw(e);
    pointer = null;
    editor.record(start);
  };
  canvas.addEventListener('pointerdown', e => {
    if (!editor.active() || pointer !== null || e.button !== 0) return;
    e.preventDefault();
    pointer = e.pointerId;
    start = editor.read();
    canvas.setPointerCapture(pointer);
    last = cell = null;
    draw(e);
  });
  canvas.addEventListener('pointermove', e => { if (e.pointerId === pointer) draw(e); });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, end);
  canvas.addEventListener('keydown', e => {
    if (!editor.active() || pointer !== null) return;
    const key = e.key, move = { ArrowUp: -W, ArrowDown: W, ArrowLeft: -1, ArrowRight: 1 }[key];
    if (!move && key !== 'Enter' && key !== ' ') return;
    e.stopPropagation(); e.preventDefault();
    if (move) cell = Math.min(W * H - 1, Math.max(0, (cell ?? 0) + move));
    else {
      const before = editor.read();
      editor.stroke(cell ?? 0, cell ?? 0);
      editor.record(before);
    }
    editor.cursor(cell ?? 0);
  });
  canvas.addEventListener('blur', () => editor.cursor(null));
}

export function createDyeStudio(cloth, original, pin) {
  const history = [];
  let tab = 'pattern', draft = cloth.thumb, color = 1, mirror = false;
  const canvas = clothCanvas(draft, scale);
  canvas.setAttribute('aria-label', '改织预览。点绘时可用方向键选格，空格或回车落笔');
  const note = h('div', { class: 'dye-fabric-note' });
  const read = () => draft === cloth.thumb ? cloth : { ...cloth, thumb: draft };
  const pinBtn = button('放进常设展台', { title: '展台保留最新三件改织稿或原作', onclick: () => pin(read()) });
  const undo = button('撤销', { 'data-fabric-undo': '', onclick: () => {
    if (!history.length) return;
    draft = history.pop(); refresh();
  } });
  const reset = button('还原', { 'data-fabric-reset': '', onclick: () => apply(cloth.thumb) });
  const tabBtns = TABS.map(([id, title]) => button(title, {
    'data-fabric-tab': id, onclick: () => { tab = id; audio.sfx('tab'); refresh(); },
  }));
  const presets = (list, transform) => list.map(([id, title]) => {
    const picture = clothCanvas(draft, 5);
    const el = button(h('span', {}, title), { 'data-fabric-style': id, onclick: () => apply(transform(draft, id)) });
    el.prepend(picture);
    return { el, update() {
      const next = transform(draft, id);
      paintClothCanvas(picture, next, 5);
      el.disabled = next === draft;
    } };
  });
  const tiles = presets(TILES, patternFabric);
  const colors = presets(COLORS, tintFabric);
  const swatches = PALETTE.map((paint, id) => button(id ? '' : '擦除', {
    'data-fabric-ink': String(id), style: { '--ink': paint || '#fff8f0' },
    'aria-label': COLOR_NAMES[id] || '擦除', title: COLOR_NAMES[id] || '擦除',
    onclick: () => { color = id; refresh(); },
  }));
  const symmetry = button('对称', { 'data-fabric-mirror': '', onclick: () => { mirror = !mirror; refresh(); } });
  const pages = {
    pattern: h('div', { class: 'dye-fabric-presets dye-row' }, ...tiles.map(o => o.el)),
    tint: h('div', { class: 'dye-fabric-presets dye-row' }, ...colors.map(o => o.el)),
    draw: h('div', { class: 'dye-fabric-brushes dye-row' }, ...swatches.slice(1), swatches[0], symmetry),
    original,
  };

  function cursor(index = null) {
    paintClothCanvas(canvas, draft, scale, tab === 'draw');
    if (index === null || tab !== 'draw') return;
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#593c68'; ctx.lineWidth = 2;
    ctx.strokeRect(index % W * scale + 1, Math.floor(index / W) * scale + 1, scale - 2, scale - 2);
  }
  function refresh() {
    const draw = tab === 'draw', changed = draft !== cloth.thumb;
    for (const btn of tabBtns) btn.setAttribute('aria-pressed', String(btn.dataset.fabricTab === tab));
    for (const [id, page] of Object.entries(pages)) page.hidden = tab !== id;
    if (draw) {
      swatches.forEach((btn, id) => btn.setAttribute('aria-pressed', String(color === id)));
      symmetry.setAttribute('aria-pressed', String(mirror));
    }
    const selected = tab === 'pattern' ? tiles : tab === 'tint' ? colors : [];
    selected.forEach(item => item.update());
    undo.disabled = !history.length;
    reset.disabled = !changed;
    canvas.tabIndex = draw ? 0 : -1;
    canvas.classList.toggle('drawing', draw);
    note.textContent = draw ? `${COLOR_NAMES[color] || '擦除'} · 拖动绘制${mirror ? ' · 左右对称' : ''}` :
      changed ? '改织预览 · 放进展台可保留' : '原作 · 试试拼花或手绘';
    cursor();
  }
  function record(before) {
    if (before === draft) return;
    history.push(before);
    if (history.length > 24) history.shift();
    refresh();
  }
  function apply(next) {
    const before = draft;
    draft = next;
    record(before);
    audio.sfx('tab');
  }

  drawingSurface(canvas, {
    active: () => tab === 'draw', read: () => draft, cursor, record,
    stroke(from, to) {
      draft = paintFabric(draft, color, from, to, mirror);
      cursor();
    },
  });
  const element = h('div', { class: 'dye-fabric-studio' },
    h('div', { class: 'dye-fabric-preview' }, canvas, note),
    h('div', { class: 'dye-fabric-console' },
      h('div', { class: 'dye-fabric-tabs dye-row' }, ...tabBtns),
      h('div', { class: 'dye-fabric-pages' }, ...Object.values(pages)),
      h('div', { class: 'dye-fabric-history dye-row' }, undo, reset, pinBtn)));
  refresh();
  return { element, read };
}
