// 相机商人莱拉摊位面板、拍照道具 3D 模型与相册存储辅助

import { cbox, box, cyl, group, mat, textPlane, mergeRigidParts } from '../core/kit.js';
import { S, bus, save, spend, stat } from '../core/state.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { h } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Character, outfitToLook } from '../models/character.js';
import { DEFAULT_OUTFIT } from '../data.js';
import { VISITORS, head, btn, price, archBtn } from './visitors.js';
import { PHOTO_POSES } from './photo-poses.js';
import { festivalDialogue } from './festival-dialogue.js';
import { albumLine, photoAlbum } from '../shared/photo-festival.js';
import { loadGallery } from './photo-local-gallery.js';
export { loadGallery, saveGallery, sessionGallery, recordGalleryShot } from './photo-local-gallery.js';

const ns = { cast: false, receive: false };

// ————— 模型 —————
export function cameraModel() {
  const g = group();
  g.add(cbox(0.5, 0.32, 0.22, '#5a4a40', 0, 0, 0, { r: 0.05 }));
  g.add(cbox(0.5, 0.1, 0.23, '#d9b98a', 0, 0.24, 0, { r: 0.03 }));
  g.add(cyl(0.13, 0.13, 0.14, '#3a2f2b', 0, 0.16, 0.14, { seg: 14, rx: Math.PI / 2 }));
  g.add(cyl(0.09, 0.09, 0.03, mat('#8fd0f5', { rough: 0.1, metal: 0.3 }), 0, 0.16, 0.2, { seg: 14, rx: Math.PI / 2, ...ns }));
  g.add(cbox(0.12, 0.07, 0.1, '#e2623c', -0.14, 0.34, 0, { r: 0.02 }));
  g.add(cbox(0.1, 0.06, 0.08, '#fff6dc', 0.15, 0.34, 0.02, { r: 0.02 }));
  return g;
}

export function stickModel() {
  const g = group();
  g.add(box(0.075, 0.32, 0.075, '#e2623c', 0, 0, 0, { r: 0.03 }));
  g.add(box(0.045, 0.7, 0.045, '#cfd6e0', 0, 0.32, 0, { r: 0.015 }));
  g.add(box(0.03, 0.42, 0.03, '#eef1f6', 0, 1.02, 0, { r: 0.01 }));
  g.add(cbox(0.2, 0.05, 0.08, '#5a4a40', 0, 1.45, 0, { r: 0.02 }));
  const c = cameraModel(); c.scale.setScalar(0.5); c.position.set(0, 1.5, 0); g.add(c);
  g.rotation.z = -0.5;
  const w = group(); w.add(g); return w;
}

// 三脚架：三条腿从顶上的云台座向外撑开，中间一根可升降的中轴和三根拉杆，顶上是带手柄的云台
export function tripodModel(withCam = true) {
  const g = group();
  const H = 1.12, WOODC = '#8a6a45', METAL = '#5a4a40';
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const yawG = group(0, H, 0); yawG.rotation.y = a;
    const leg = group(0.05, 0, 0); leg.rotation.z = 0.36; // 腿从顶上往外、往下撑
    leg.add(cbox(0.06, 0.62, 0.06, WOODC, 0, -0.31, 0, { r: 0.02 }));
    leg.add(cbox(0.045, 0.6, 0.045, '#a9865c', 0, -0.9, 0, { r: 0.015 }));
    leg.add(cbox(0.075, 0.05, 0.075, METAL, 0, -0.6, 0, { r: 0.015 }));
    leg.add(cbox(0.07, 0.06, 0.07, '#3a2f2b', 0, -1.19, 0, { r: 0.02 }));
    yawG.add(leg);
    // 拉杆：从中轴下端连到腿的中段
    const brace = cbox(0.3, 0.025, 0.025, METAL, 0.17, -0.6, 0, { r: 0.008, rz: 0.2 });
    yawG.add(brace);
    g.add(yawG);
  }
  g.add(cyl(0.035, 0.035, 0.62, '#cfd6e0', 0, H - 0.56, 0, { seg: 8 }));
  g.add(cyl(0.1, 0.12, 0.09, METAL, 0, H - 0.03, 0, { seg: 10 }));
  g.add(cyl(0.06, 0.06, 0.07, '#cfd6e0', 0, H + 0.06, 0, { seg: 8 }));
  g.add(cbox(0.2, 0.04, 0.14, METAL, 0, H + 0.15, 0, { r: 0.012 }));
  g.add(cbox(0.03, 0.03, 0.3, METAL, 0.09, H + 0.1, -0.16, { r: 0.01, rx: 0.5 }));
  g.add(cbox(0.045, 0.045, 0.1, '#e2623c', 0.09, H + 0.03, -0.31, { r: 0.015, rx: 0.5 }));
  if (withCam) { const c = cameraModel(); c.scale.setScalar(0.7); c.position.set(0, H + 0.17, 0); g.add(c); }
  return g;
}

export function stall() {
  const g = group();
  g.add(box(1.9, 0.76, 0.8, '#6b6b4e', 0, 0, 0, { r: 0.08 }));
  g.add(box(2.04, 0.08, 0.94, '#d9b98a', 0, 0.76, 0, { r: 0.03 }));
  const t = textPlane('拍照道具', { color: '#fff6dc', height: 0.22, size: 44 });
  t.position.set(0, 0.42, 0.41);
  g.add(t);
  [-0.6, 0, 0.55].forEach((x, i) => { const c = cameraModel(); c.scale.setScalar(0.6 + (i % 2) * 0.1); c.position.set(x, 0.84, 0.05); c.rotation.y = (i - 1) * 0.3; g.add(c); });
  const tp = tripodModel(); tp.position.set(1.5, 0, 0.2); tp.rotation.y = -0.5; g.add(tp);
  // 身后拉一根绳，夹着几张洗好的照片
  for (const sx of [-1, 1]) g.add(box(0.07, 2.3, 0.07, '#8a6a45', sx * 1.05, 0, -0.5, { r: 0.025 }));
  const photos = [];
  for (let i = 0; i < 6; i++) {
    const u = i / 5, x = -0.9 + u * 1.8, y = 2.16 - Math.sin(u * Math.PI) * 0.18;
    const ph = group(x, y, -0.5);
    ph.add(cbox(0.3, 0.36, 0.02, '#ffffff', 0, -0.2, 0, { r: 0.01, ...ns }));
    ph.add(cbox(0.24, 0.22, 0.022, ['#8fd0f5', '#ffc2d6', '#a9e3a0', '#ffe27a', '#c9b6f2', '#ffb38a'][i], 0, -0.14, 0.002, ns));
    ph.add(cbox(0.05, 0.08, 0.04, '#e2623c', 0, 0, 0, { r: 0.01 }));
    ph.userData.ph = i; g.add(ph); photos.push(ph);
  }
  g.add(cbox(2.1, 0.02, 0.02, '#8a6a45', 0, 2.1, -0.5, ns));
  g.userData.dyn = photos;
  g.userData.tick = (time) => photos.forEach((p) => { p.rotation.z = Math.sin(time * 1.3 + p.userData.ph) * 0.1; });
  mergeRigidParts(g, { bakeColors: true });
  return g;
}

export const gearIco = (id) => icon('gear:' + id, () => (id === 'camera' ? cameraModel() : id === 'stick' ? stickModel() : tripodModel()), { yaw: 0.5, pitch: 0.3 });

// 商品缩略图使用真实角色动作，只渲染到图标；预览不解锁姿势，也不计拍照次数。
export const poseIco = (pose) => icon('photo-pose:' + pose.id, () => {
  const ch = new Character(outfitToLook(DEFAULT_OUTFIT));
  ch.noEmotes = true; ch.t = ch.phase = 0; ch.blinkT = 20; ch.setPose(pose.motion);
  for (let i = 0; i < 24; i++) ch.update(1 / 30);
  return ch.root;
}, { yaw: 0.2, pitch: 0.12, zoom: 1.05 });

// ————— 莱拉的摊子 —————
const LINES = [
  '最近在小镇拍到好多有意思的瞬间，真想马上拿去琢磨新道具……咳，跑题了。要看看拍照的家伙吗？',
  '光线好的时候别光顾着赶路，停下来拍一张。照片不会骗人，它只是比你记得更清楚。',
  '拍别人之前先打个招呼，这是我的规矩。大喵除外，它不听。',
];

// 镜头 / 滤镜 / 相框器材规格与暗房冲印能力标签
const GEAR_STUDIO_SPECS = {
  camera: {
    badge: '50mm 光学标头',
    tags: ['📷 随身快门', '🎞️ 胶片滤镜', '🖼️ 纪念相框'],
    craft: '解锁取景器、多档氛围滤镜与拍立得白边相框冲印',
  },
  stick: {
    badge: '18-70mm 广角变焦',
    tags: ['🔭 滑轨变焦', '🏞️ 广角画幅', '👥 同框加成'],
    craft: '支持自由推拉景别，将小镇花海、地标天际线与伙伴一同收入画框',
  },
  tripod: {
    badge: '落地云台 · 3s延时',
    tags: ['📐 稳定云台', '⏱️ 延时快门', '🏛️ 全身构图'],
    craft: '离机架设三秒延时自拍，轻松完成远景全身摆拍与节日地标留影',
  },
};

const DEFAULT_FESTIVAL_RUBRIC = [
  { dim: '📍 地标与景别构图', detail: '对准庆典舞台、花坊或海湾地标取景，善用变焦杆与三脚架拓展画幅', score: '构图 40%' },
  { dim: '👗 穿搭与镜头动作', detail: '换上契合时令主题的穿搭，并在倒计时内舒展学会的特色拍照姿势', score: '表现 35%' },
  { dim: '🎞️ 滤镜光影与相框', detail: '搭配晨昏光影与胶片滤镜，加盖拍立得纪念相框与日期印章', score: '暗房 25%' },
];

export function formatFestivalReviewRows(entry) {
  const raw = Array.isArray(entry?.review) ? entry.review : [];
  if (!raw.length) return DEFAULT_FESTIVAL_RUBRIC;
  return raw.map((item, idx) => {
    if (item && typeof item === 'object') {
      const pts = item.score ?? item.points ?? item.bonus;
      return {
        dim: String(item.label || item.title || item.name || `评审项 #${idx + 1}`),
        detail: String(item.detail || item.text || item.desc || '符合莱拉节日留影评审标准'),
        score: pts !== undefined ? (Number(pts) > 0 ? `+${pts} 分` : `${pts} 分`) : String(item.tag || '✓ 达成'),
      };
    }
    const text = String(item || '').trim();
    const scoreMatch = /([+-]\d+\s*(?:分|噗灵)?)/.exec(text);
    const parts = text.split(/[：:]/);
    return {
      dim: parts.length > 1 ? parts[0].trim() : `评审明细 #${idx + 1}`,
      detail: parts.length > 1 ? parts.slice(1).join('：').trim() : text,
      score: scoreMatch ? scoreMatch[1] : '✓ 佳作评定',
    };
  });
}

function renderFestivalReviewBoard(own) {
  const entries = mergedGalleryEntries();
  const latest = entries.find((e) => Array.isArray(e.review) && e.review.length) || entries[0] || null;
  const rows = formatFestivalReviewRows(latest);
  const taskDoneCount = entries.filter((e) => e.task).length;
  const gearCount = ['camera', 'stick', 'tripod'].filter((k) => own?.[k]).length;
  return h('section', { class: 'cn-block photo-review-board bento-row-card', 'data-photo-review-board': '1' },
    h('div', { class: 'photo-review-head bento-stat-bar' },
      h('h3', { class: 'photo-shop-title' }, '🏆 莱拉的节日留影评审与得分明细'),
      h('div', { class: 'photo-review-badges' },
        h('span', { class: 'photo-review-pill' }, `器材配置 ${gearCount}/3`),
        h('span', { class: 'photo-review-pill' }, `相册留影 ${entries.length} 张`),
        taskDoneCount > 0 && h('span', { class: 'photo-review-pill ok' }, `达成课题 ${taskDoneCount} 项`))),
    latest
      ? h('div', { class: 'photo-review-latest bento-tile' },
        h('div', { class: 'photo-review-meta' },
          h('strong', {}, `📷 最近留影：${latest.stamp || albumLine(latest)}`),
          latest.poseName && h('span', { class: 'photo-review-pose' }, `动作：${latest.poseName}`)),
        latest.task && h('p', { class: 'photo-review-task' }, `🎯 节日留影课题结算：${latest.task}`))
      : h('p', { class: 'fine' }, '带上相机在小镇地标与庆典现场留影，莱拉会按构图景别、穿搭动作与滤镜相框为你生成评审得分明细。'),
    h('div', { class: 'photo-review-table', role: 'list', 'aria-label': '节日留影评审得分明细' },
      ...rows.map((r) => h('div', { class: 'photo-review-row bento-tile', role: 'listitem' },
        h('div', { class: 'photo-review-col-main' },
          h('strong', { class: 'photo-review-dim' }, r.dim),
          h('span', { class: 'photo-review-detail' }, r.detail)),
        h('span', { class: 'photo-review-score num' }, r.score)))));
}

export function openLailaPanel(game, opts = {}, deps = {}) {
  const { gear = [], canShop, ownsPhotoPose, buyPhotoPose, enterPhoto } = deps;
  const ui = game.ui, L = VISITORS.laila;
  const backOpts = (!opts.onBack && ui._pendingModalBack) ? { ...ui._pendingModalBack, ...opts } : { ...opts };
  if (ui._pendingModalBack) ui._pendingModalBack = null;
  let m, offDay, say = null;
  const body = h('div', {
    class: 'cn photo-shop',
    onkeydown: (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const row = e.target?.closest?.('.row, .shop-list, .photo-pose-shop');
        if (!row || !body.contains(row)) return;
        if (row.classList.contains('row') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
        const btns = [...row.querySelectorAll('button:not(:disabled)')];
        const idx = btns.indexOf(e.target?.closest?.('button'));
        if (idx < 0 || btns.length < 2) return;
        e.preventDefault();
        audio.sfx('tab');
        const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        btns[(idx + step + btns.length) % btns.length]?.focus({ preventScroll: true });
      }
    },
  });
  const greeting = h('p', { class: 'say festival-say bento-stat-bar' });
  const refreshGreeting = () => {
    const line = festivalDialogue('laila');
    greeting.hidden = !line; greeting.textContent = line ? `「${line}」` : '';
  };
  const render = () => {
    const own = S.live.photo;
    const prevScroll = body.scrollTop;
    const hadFocus = body.contains?.(globalThis.document?.activeElement);
    const prevFocusIdx = hadFocus ? [...body.querySelectorAll('button:not(:disabled)')].indexOf(globalThis.document.activeElement) : -1;
    const ownedPosesCount = PHOTO_POSES.filter(p => !p.price || ownsPhotoPose(p.id)).length;
    const studioGearCount = ['camera', 'stick', 'tripod'].filter(k => own?.[k]).length;
    refreshGreeting();
    body.replaceChildren(
      head(L),
      greeting,
      h('p', { class: 'say bento-stat-bar' }, `「${say || LINES[(S.gday || 0) % LINES.length]}」`),
      h('div', { class: 'photo-studio-banner bento-stat-bar' },
        h('span', { class: 'photo-review-pill' }, `📷 器材装配 ${studioGearCount}/3`),
        h('span', { class: 'photo-review-pill' }, `💃 动作掌握 ${ownedPosesCount}/${PHOTO_POSES.length}`),
        h('span', { class: 'photo-review-pill ok num' }, `🎞️ 累计快门 ${own.shots || 0} 次`)),
      h('div', { class: 'shop-list' }, gear.map((it) => {
        const has = !!own[it.id], locked = it.need && !own[it.need];
        const spec = GEAR_STUDIO_SPECS[it.id];
        return h('div', { class: 'cn-block shop-item bento-row-card bento-tile' + (has ? ' ok' : ''), 'data-gear-id': it.id },
          h('img', { src: gearIco(it.id), alt: '' }),
          h('div', {},
            h('h4', {}, it.name, has && h('em', {}, '已拥有')),
            h('p', {}, it.desc),
            spec && h('div', { class: 'photo-gear-meta' },
              h('span', { class: 'photo-gear-spec-badge' }, spec.badge),
              ...spec.tags.map((t) => h('span', { class: 'photo-gear-tag' }, t)),
              h('small', { class: 'photo-gear-craft' }, spec.craft))),
          has ? h('span', { class: 'rw' }, '在用了') : locked ? h('span', { class: 'rw' }, '先买相机') : btn('gold sm', ['买 ', price(it.price)], () => {
            if (!canShop(game)) { ui.toast('走到莱拉的摊子前再买吧'); return; }
            if (S.live.photo[it.id] || (it.need && !S.live.photo[it.need]) || !spend(it.price)) return;
            S.live.photo[it.id] = true; save(); stat('photo_gear');
            audio.sfx('buy');
            say = it.id === 'camera' ? '好眼光！右下角多了个相机按钮，点它就能拍。先对着自己来一张？' : it.id === 'stick' ? '有了它，拍照时拖右边的滑条就能拉远拉近，身后的风景也装得下。' : '把它往地上一立，按「放下支架」，人走进去，三秒后咔嚓。';
            ui.toast(`买下了「${it.name}」`, { icon: gearIco(it.id), kind: 'live-reward' });
            bus.emit('photoGear'); render();
          }));
      })),
      h('h3', { class: 'photo-shop-title' }, '💃 莱拉的镜头姿势课'),
      h('p', { class: 'fine' }, '站好、开心、转圈免费使用。新姿势一次购买，永久学会；自拍和支架中都会持续循环。图片是动作中的一个瞬间。'),
      h('div', { class: 'photo-pose-shop' }, PHOTO_POSES.filter(p => p.price > 0).map(pose => {
        const has = ownsPhotoPose(pose.id);
        return h('div', { class: 'photo-pose-sale bento-row-card bento-tile' + (has ? ' ok' : '') },
          h('img', { src: poseIco(pose), alt: pose.desc }),
          h('div', {},
            h('h4', {}, pose.name),
            h('p', {}, pose.desc),
            has ? h('span', { class: 'photo-pose-owned' }, '已学会') : h('button', {
              type: 'button', class: 'btn gold sm', 'data-buy-pose': pose.id, disabled: !own.camera,
              onclick: () => {
                audio.sfx('click');
                const result = buyPhotoPose(game, pose.id);
                if (!result.ok) { ui.toast(result.error); render(); return; }
                say = `学会了「${pose.name}」！打开相机，在姿势栏直接选它就行。`;
                ui.toast(`学会了「${pose.name}」`, { kind: 'live-reward' }); render();
              },
            }, own.camera ? ['学会 · ', price(pose.price)] : '先买相机')));
      })),
      renderFestivalReviewBoard(own),
      h('div', { class: 'row cn-act' }, archBtn(game, 'laila', () => m, { ...backOpts, focusSelector: '[data-visitor-arch="laila"]' }), own.camera ? btn('', '现在就拍一张', () => { m.close(true); enterPhoto?.(game); }) : btn('alt sm', '下次再来', () => m.close())));
    body.scrollTop = prevScroll;
    if (hadFocus && (!globalThis.document?.activeElement || globalThis.document.activeElement === globalThis.document?.body)) {
      const nextBtns = [...body.querySelectorAll('button:not(:disabled)')];
      nextBtns[prevFocusIdx >= 0 ? Math.min(prevFocusIdx, nextBtns.length - 1) : 0]?.focus?.({ preventScroll: true });
    }
  };
  render();
  m = ui.modal(body, { ribbon: '来访', cls: 'live-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel, onClose: () => offDay?.() });
  if (backOpts.focusSelector) body.querySelector(backOpts.focusSelector)?.focus({ preventScroll: true });
  offDay = bus.on('newDay', refreshGreeting);
  return m;
}


export function makeThumbUrl(sourceCanvas, fallbackUrl) {
  try {
    const sw = sourceCanvas?.width || 0, sh = sourceCanvas?.height || 0;
    if (!sw || !sh) return fallbackUrl || '';
    const scale = Math.min(1, 480 / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * scale));
    c.height = Math.max(1, Math.round(sh * scale));
    const ctx = c.getContext('2d');
    if (!ctx) return fallbackUrl || '';
    ctx.drawImage(sourceCanvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.76) || fallbackUrl || '';
  } catch {
    return fallbackUrl || '';
  }
}

export function fallbackCardSvg(entry) {
  const title = String(entry?.stamp || albumLine(entry) || `第 ${entry?.n || 1} 张照片`).replace(/[<>&"]/g, '');
  const sub = String(entry?.task ? `完成任务：${entry.task}` : '暖暖的方块小镇 · 旅途留念').replace(/[<>&"]/g, '');
  const svgXml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffeef5"/><stop offset="100%" stop-color="#fff6e0"/></linearGradient></defs><rect width="480" height="300" rx="16" fill="url(#g)"/><circle cx="240" cy="118" r="44" fill="#fff" opacity="0.85"/><text x="240" y="132" text-anchor="middle" font-size="40">📷</text><text x="240" y="205" text-anchor="middle" font-size="18" fill="#5b4331" font-weight="bold">${title}</text><text x="240" y="238" text-anchor="middle" font-size="14" fill="#8b6f5c">${sub}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svgXml);
}

export function mergedGalleryEntries(last) {
  const stored = loadGallery();
  const byN = new Map();
  for (const item of stored) {
    const image = /^data:image\/(?:jpeg|png|webp);base64,/i.test(item.dataUrl) ? item.dataUrl : '';
    byN.set(Number(item.n), { ...item, dataUrl: image });
  }
  for (const meta of photoAlbum(S)) {
    const n = Number(meta.n || 0);
    if (!n) continue;
    const prev = byN.get(n) || {};
    byN.set(n, {
      ...meta,
      ...prev,
      n,
      stamp: prev.stamp || meta.stamp || albumLine(meta),
      name: prev.name || `暖暖的方块小镇-照片${String(n).padStart(3, '0')}.jpg`,
    });
  }
  if (last?.n && !byN.has(Number(last.n))) {
    byN.set(Number(last.n), {
      n: last.n,
      name: last.name,
      stamp: last.stamp,
      day: last.meta?.day,
      zone: last.meta?.zone,
      pose: last.meta?.pose,
      poseName: last.meta?.poseName,
      task: last.tasks?.map(t => `${t.name} +${t.reward}`).join('、') || '',
      review: last.review || [],
      url: last.url,
    });
  }
  return [...byN.values()].sort((a, b) => Number(b.n) - Number(a.n));
}

// 存照片：安卓 App 直接写进系统相册；浏览器和电脑版使用 Blob 下载。
// 部分手机浏览器会忽略 data: URL 的 download 属性，所以优先转成 blob: URL，
// 失败时保留原图链接，让玩家可以打开图片后长按保存。
function photoBlob(url) {
  try {
    const comma = String(url).indexOf(',');
    if (comma < 0) return null;
    const meta = String(url).slice(0, comma);
    const raw = atob(String(url).slice(comma + 1));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const type = /data:([^;,]+)/i.exec(meta)?.[1] || 'image/jpeg';
    return new Blob([bytes], { type });
  } catch { return null; }
}

// 分享需要用户当次选择。失败或取消时不向设备另存副本。
export async function sharePhoto(url, name) {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return '';
  const blob = photoBlob(url);
  if (!blob || typeof File !== 'function') return '';
  try {
    const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
    if (!navigator.canShare({ files: [file] })) return '';
    await navigator.share({ files: [file], title: '暖暖的方块小镇照片' });
    return '已打开系统分享面板';
  } catch (error) {
    if (error?.name === 'AbortError') return '已取消分享';
    return '';
  }
}

export function savePhotoFile(url, name) {
  const nat = window.NikkiNative;
  if (typeof nat?.savePhoto === 'function') {
    // Android WebView 不会接管 Blob 下载，原生拒绝后保留原片和可重试的入口。
    try {
      if (nat.savePhoto(url.split(',')[1], name)) return '已保存到相册';
    } catch { /* 与系统相册拒绝写入走同一个提示 */ }
    return '未能保存到系统相册，请重试或长按照片保存。';
  }
  try {
    const blob = photoBlob(url);
    const href = blob && URL.createObjectURL ? URL.createObjectURL(blob) : url;
    const a = h('a', { href, download: name, style: { position: 'fixed', left: '-10000px', width: '1px', height: '1px' } });
    document.body.append(a); a.click(); setTimeout(() => a.remove(), 500);
    if (blob && href.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(href), 60000);
    return /Electron/i.test(navigator.userAgent) ? '已请求保存，请查看「图片/暖暖的方块小镇」' : app.mobile ? '已请求下载，请查看通知。也可长按照片保存' : '已发起下载，请查看下载目录';
  } catch (e) { return ''; }
}
