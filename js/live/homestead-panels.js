// 牧场、厨房与成品的操作界面。经济和计时由共享规则处理，界面不另存一份库存。
import { panelArt } from '../ui/components/panel-art.js';
import * as THREE from 'three';
import { S, bus, save } from '../core/state.js';
import { applyHomesteadAction } from '../core/homestead-actions.js';
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { icon } from '../core/icon-renderer.js';
import { disposeSceneResources } from '../core/kit.js';
import { CROP, DECO, FRUIT } from '../data.js';
import { BUILD_LOT } from '../world/build-constants.js';
import { blueprintSite, buildMirrorSelection, quoteBuildChange, commitBuildChange } from '../world/decor/build-guide.js';
import { buildSupportMap } from './build-support-map.js';
import { decorPlanMap } from '../ui/decor-plan-map.js';
import { isBuildRoof, yardLevel, MAX_YARD_LEVEL, validateYardLayout, buildTrimSuggestions, buildSelectionRect, buildSelection, buildCopy, buildLayers, buildVisible, buildIssueHighlights, buildWorkPlane, BUILD_MATERIAL_SETS, buildMaterialPatch, buildMaterialSummary, BUILD_BLUEPRINTS, blueprintEntries, blueprintSteps, buildResidentUse, buildWorkPack, buildWorkPreview, buildCompletionGoals } from '../world/yard-building.js';
import * as rules from '../shared/homestead.js';
import { getHomesteadNextStep } from '../shared/homestead-next-step.js';
import { selectFieldTarget } from '../shared/farming.js';
import { animalCarePlan } from '../shared/animal-care-plan.js';
import { withMealReserve } from '../ui/components/meal-confirm.js';
import { getMealPrep } from '../shared/meal-prep.js';
import { kitchenRecipes } from '../shared/homestead-recipe-search.js';
import { recipeSidebar } from './homestead-recipe-list.js';
import { createDish, animateDish, createAnimal } from '../models/homestead.js';
import { createAnimalActivity } from './homestead-animal-play.js';
import { careHint } from './homestead-care-plan.js';
import { mountCookingPlay } from './homestead-cooking-play.js';
import { mountAnimalWalkHUD } from './animal-walk-hud.js';
import { createHomesteadViews } from './homestead-ranch-views.js';

const QUALITY = { normal: '家常', tasty: '可口', fine: '精致' };
const METHOD = { stir: '调温与轻搅', flip: '掌握出炉时机', assemble: '组装与点缀' };
const button = (text, fn, cls = '', attrs = {}) => h('button', { type: 'button', class: `hs-button bento-tile ${cls}`.trim(), onclick: fn ? (e) => {
  if (e.currentTarget?.isConnected === false) return;
  audio.init(); audio.sfx('click'); return fn(e);
} : undefined, ...attrs }, text);
const small = text => h('p', { class: 'hs-muted' }, text);
const title = (text, sub) => h('div', { class: 'hs-section-title' }, h('h3', {}, text), sub && small(sub));
const itemName = id => rules.PANTRY[id]?.name || CROP[id]?.name || FRUIT[id]?.name || id;
const timeLeft = ms => ms <= 0 ? '即将完成' : ms < 60000 ? `${Math.ceil(ms / 1000)} 秒` : `${Math.ceil(ms / 60000)} 分钟`;
const safeDish = key => { const [recipe, quality = 'normal', variant = 'plain'] = key.split(':'); return { recipe, quality, variant }; };
const dishIcon = (id, quality = 'normal', variant = 'plain') => icon(`homestead:dish:${id}:${quality}:${variant}`, () => createDish(id, { quality, variant: variant === 'milky' ? 'milk' : 'base' }), { pitch: .58, yaw: .5, size: 192, zoom: .92 });
const animalIcon = (kind, look = 0) => icon(`homestead:animal:${kind}:${look}`, () => createAnimal(kind, { coat: look }), { pitch: .23, yaw: .55, size: 192 });

// 仅当前打开的面板拥有一个实时预览；列表缩略图复用项目已有的共享图标渲染器。
function makePreview(host, recipe, options = {}) {
  let renderer, scene, model, frame = 0, disposed = false, last = performance.now(), elapsed = 0, spinning = false;
  let resizeObserver, phase = options.cooking ? Math.floor((options.progress?.() || 0) * 4) / 4 : 1, dirty = true, lastPaint = -Infinity;
  const stats = { renders: 0, sleeping: false, disposed: false };
  let wake = () => {};
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.domElement.setAttribute('aria-label', `${rules.RECIPE[recipe]?.name || '料理'}的三维预览`);
    renderer.domElement.setAttribute('role', 'img');
    host.append(renderer.domElement);
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfffcf7, 0xb59d8a, 2));
    const sun = new THREE.DirectionalLight(0xffefd8, 2.7); sun.position.set(-3, 5, 3); scene.add(sun);
    const build = currentPhase => createDish(recipe, { quality: options.quality || 'fine', variant: options.variant === 'milky' ? 'milk' : 'base', phase: currentPhase });
    model = build(phase);
    scene.add(model);
    const bounds = new THREE.Box3().setFromObject(model), center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.z, size.y * 1.4, .5) * .77;
    const camera = new THREE.OrthographicCamera(-radius, radius, radius, -radius, .01, 100);
    camera.position.set(center.x + 2.8, center.y + 3.5, center.z + 5.5); camera.lookAt(center);
    wake = () => { if (disposed) return; dirty = true; last = performance.now(); stats.sleeping = false; if (!frame) frame = requestAnimationFrame(render); };
    const resize = () => {
      if (disposed) return;
      const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight), ratio = width / height;
      camera.left = -radius * Math.max(1, ratio); camera.right = -camera.left;
      camera.top = radius * Math.max(1, 1 / ratio); camera.bottom = -camera.top;
      camera.updateProjectionMatrix(); renderer.setSize(width, height, false); wake();
    };
    function render(now) {
      frame = 0; if (disposed) return;
      if (document.hidden || document.documentElement.classList.contains('landscape-required') || options.paused?.()) { last = now; stats.sleeping = true; return; }
      if (now - lastPaint < 1000 / 30) { frame = requestAnimationFrame(render); return; }
      const dt = Math.max(0, (now - last) / 1000); last = now;
      elapsed += dt;
      const progress = options.progress?.() ?? 1;
      const nextPhase = options.cooking ? Math.floor(Math.min(1, progress) * 4) / 4 : 1;
      if (nextPhase !== phase) { const rotation = model.rotation.y; scene.remove(model); disposeSceneResources(model); model = build(nextPhase); model.rotation.y = rotation; model.userData.animationStart = 0; scene.add(model); phase = nextPhase; dirty = true; }
      const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (spinning) model.rotation.y += dt * .45;
      if (!reduced) animateDish(model, elapsed);
      else if (model.userData.parts?.steam) model.userData.parts.steam.visible = false;
      // 最后一次把蒸汽等短演出落到静止态，随后不再提交WebGL绘制或空转RAF。
      const moving = spinning || (!!options.cooking && progress < 1) || (!reduced && elapsed < 30);
      if (dirty || moving || !stats.sleeping) { renderer.render(scene, camera); stats.renders++; lastPaint = now; dirty = false; }
      stats.sleeping = !moving;
      if (moving) frame = requestAnimationFrame(render);
    }
    document.addEventListener('visibilitychange', wake); window.addEventListener('resize', wake);
    resizeObserver = new ResizeObserver(resize); resizeObserver.observe(host); resize();
    return { stats, wake, rotate: () => { spinning = !spinning; wake(); }, dispose: () => {
      if (disposed) return; disposed = true; stats.disposed = true; stats.sleeping = true; cancelAnimationFrame(frame); resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', wake); window.removeEventListener('resize', wake);
      disposeSceneResources(scene); renderer.renderLists.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    } };
  } catch (error) {
    document.removeEventListener('visibilitychange', wake); window.removeEventListener('resize', wake); cancelAnimationFrame(frame);
    if (scene) disposeSceneResources(scene); renderer?.dispose(); renderer?.forceContextLoss(); renderer?.domElement.remove();
    host.replaceChildren(h('img', { src: dishIcon(recipe), alt: rules.RECIPE[recipe]?.name || '料理', class: 'hs-preview-fallback' }));
    // 无WebGL预览时仍保留制作计时及可操作路径，不创建额外的空转计时器。
    return { stats, wake() {}, rotate() {}, dispose() { stats.disposed = true; resizeObserver?.disconnect(); host.replaceChildren(); } };
  }
}

// ——— 海风岛建造工作台：把 yard-building.js 的批量与结构能力接到界面上 ———
// 在其他区域只读预览。确认后重新检查来源、库存和支撑，不能用复制或蓝图绕过装修经济。
function buildWorkbenchPanel(game, ui) {
  const identity = S, decor = game.town.decors.build;
  let layer = 0, showFloors = null, showRoofs = true, pack = null, corner = 0;
  let selectedState, previous, pending = false, closed = false;
  let sel = { x0: 0, z0: 0, x1: 4, z1: 4 };
  const body = h('div', {
    class: 'hs-build-workbench',
    onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.target?.tagName === 'INPUT') return;
      const grp = e.target?.closest?.('[data-bw-row]');
      if (!grp || !body.contains(grp)) return;
      const btns = [...grp.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true }); audio.sfx('tab');
    },
  });
  const entries = () => (Array.isArray(S.buildPlaced) ? S.buildPlaced : []);
  const inBounds = (x, z) => x >= 0 && z >= 0 && x < BUILD_LOT.cols && z >= 0 && z < BUILD_LOT.rows;
  const check = (next) => validateYardLayout(next, DECO, { zone: 'build', freeBuild: true, inBounds });
  const inspect = list => buildIssueHighlights(list, DECO, { inBounds });
  const fail = (result) => {
    const reasons = result && (result.error ? [result.error] : result.reasons || result.errors);
    const text = Array.isArray(reasons) && reasons.length ? (typeof reasons[0] === 'string' ? reasons[0] : reasons[0].reason || reasons[0].message) : '当前布局不允许这样改';
    ui.toast(`这套改动过不了结构检查：${text}`, { kind: 'warn', life: 3200 });
  };
  const editable = () => game.town.zone === 'build' && !game.busy && !game.town.decor.active && S === identity;
  const current = () => editable() && !closed && body.isConnected && entries() === selectedState;
  const commit = async (next, undo = false) => {
    if (!current() || pending) { ui.toast('请到岛上的工作台重新查看当前布局'); return false; }
    const result = check(next);
    if (!result.ok) { fail(result); return false; }
    const quote = quoteBuildChange(decor, next);
    if (!quote.ok) { ui.toast(quote.error, { kind: 'warn' }); return false; }
    if (quote.cost) {
      pending = true;
      const items = quote.missing.map(n => n.name + ' ×' + n.count).join('、');
      const yes = await ui.confirm('用库存并补齐建材？', `还缺${items}。确认后立即支付 ${fmt(quote.cost)} 噗灵。撤回时新购的建材会收进仓库。`, '确认支付');
      pending = false;
      if (!yes || !current()) return false;
    }
    const before = entries();
    const saved = commitBuildChange(decor, quote);
    if (!saved.ok) { ui.toast(saved.error, { kind: 'warn' }); return false; }
    previous = undo ? null : { before, after: entries() };
    pack = null;
    render();
    ui.toast(undo ? '已还原上一步布局，余料收进仓库' : '已保存，可在工作台撤回上一步');
    return true;
  };
  const section = (titleText, ...children) => h('section', { class: 'hs-bw-section bento-row-card' },
    h('h4', {}, titleText), ...children);
  const line = (textValue, cls = '') => h('p', { class: `hs-muted hs-bw-line ${cls}`.trim() }, textValue);
  const row = (...children) => h('div', { class: 'hs-bw-row', 'data-bw-row': '' }, ...children);
  const limit = key => (key[0] === 'x' ? BUILD_LOT.cols : BUILD_LOT.rows) - 1;
  const clampCoord = (key, val) => Math.max(0, Math.min(limit(key), Math.floor(Number(val) || 0)));
  const num = (box, key, labelText) => {
    const input = h('input', {
      type: 'number', min: '0', max: String(limit(key)), value: String(sel[key]),
      class: 'hs-bw-num', 'aria-label': labelText || `选区 ${key}`, 'data-bw-input': key,
      oninput: (e) => { sel = { ...sel, [key]: clampCoord(key, e.target.value) }; },
      onchange: () => render(),
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); render(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.currentTarget.blur(); } },
    });
    const stepBy = (delta) => {
      sel = { ...sel, [key]: clampCoord(key, (sel[key] || 0) + delta) };
      render();
    };
    return h('span', { class: 'hs-bw-num-group' },
      button('−', () => stepBy(-1), 'subtle hs-bw-step', { 'aria-label': `${labelText || key} 减 1`, 'data-bw-step': `${key}:-1` }),
      input,
      button('+', () => stepBy(1), 'subtle hs-bw-step', { 'aria-label': `${labelText || key} 加 1`, 'data-bw-step': `${key}:1` }));
  };
  const onPlane = e => layer === MAX_YARD_LEVEL ? isBuildRoof(e.id) : !isBuildRoof(e.id) && yardLevel(e) === layer;
  const selectPlane = visible => {
    const target = visible.filter(onPlane);
    corner = 0;
    if (!target.length) {
      sel = { ...sel, scope: 'plane' };
      ui.toast('这一层没有可见的构件。可以先检查楼层或屋顶显隐。');
      return;
    }
    sel = {
      scope: 'plane',
      x0: Math.min(...target.map(e => e.gx)), z0: Math.min(...target.map(e => e.gz)),
      x1: Math.max(...target.map(e => e.gx)), z1: Math.max(...target.map(e => e.gz)),
    };
  };
  const render = () => {
    if (!body.isConnected && body.childElementCount) return;
    const prevScroll = body.scrollTop || 0;
    const ae = globalThis.document?.activeElement;
    const bwAttr = ae && body.contains?.(ae) && [...(ae.attributes || [])].find(a => a.name.startsWith('data-bw-'));
    const prevAct = bwAttr ? `[${bwAttr.name}="${bwAttr.value}"]` : '';
    const list = entries();
    selectedState = list;
    const layers = buildLayers(list);
    const plane = buildWorkPlane(layer);
    const trim = buildTrimSuggestions(list);
    const issues = inspect(list);
    const materials = buildMaterialSummary(list);
    const use = buildResidentUse(list);
    const goals = buildCompletionGoals(list);
    const rect = buildSelectionRect({ x: sel.x0, z: sel.z0 }, { x: sel.x1, z: sel.z1 });
    const visible = buildVisible(list, { floors: showFloors, roofs: showRoofs });
    const single = sel.scope === 'plane';
    const scopeName = single ? '仅' + plane.name : '可见各层';
    const picked = buildSelection(single ? visible.filter(onPlane) : visible, rect);
    const preview = pack ? buildWorkPreview(pack) : null;
    const pick = (x, z) => {
      sel = corner ? { ...sel, x1: x, z1: z } : { x0: x, z0: z, x1: x, z1: z, scope: sel.scope };
      corner = 1 - corner;
      render();
    };
    const setWB = (...nodes) => { body.replaceChildren(...nodes.filter(Boolean)); if (prevScroll) body.scrollTop = prevScroll; if (prevAct) body.querySelector?.(prevAct)?.focus?.({ preventScroll: true }); };
    setWB(
      h('h2', { class: 'hs-bw-title' }, '海风岛建造工作台'),
      line(`${list.length} 件构件 · ${layers.line} · ${materials.line}`, 'bento-stat-bar'),
      h('section', { class: 'hs-bw-overview' },
        decorPlanMap({ placed: visible, floor: S.buildFloor }, BUILD_LOT, { rect, onPick: pick, label: '海风岛工坊选区' }),
        h('div', {}, line(editable() ? '点平面图框选两角，或在下方输入格点。' : '当前只读，乘船到岛上可直接操作。'),
          line(`${corner ? '请点对角' : '请点起点'} · ${scopeName} · 命中 ${picked.length} 件，隐藏层不参与选区`),
          line('复制和搭建先用库存，补购前会确认。'),
          previous?.after === list && button('撤回上一步', () => commit(previous.before, true), 'subtle', { 'data-bw-undo': '' }))),
      // 1 转角收口建议（只建议既有构件）
      section('转角收口',
        line(trim.line),
        ...trim.corners.slice(0, 4).map((corner) => row(
          h('span', { class: 'hs-bw-tag' }, `(${corner.x}, ${corner.z}) ${corner.level + 1}F`),
          button('补一根转角柱', () => {
            commit([...list, { id: 'yard_column', gx: corner.x, gz: corner.z, rot: 0, level: corner.level }]);
          }, 'subtle', { 'data-bw-column': `${corner.x},${corner.z},${corner.level}` }),
        )),
        line(trim.corners.length ? '缺口先补墙角，再往上加一层。' : '柱子和墙能托住上方的楼板。')),
      // 2 框选 / 镜像 / 复制
      section('框选 · 镜像 · 复制',
        row(h('span', { class: 'hs-bw-tag' }, '选区 x/z'),
          num(sel, 'x0', '起点 X'), num(sel, 'z0', '起点 Z'),
          h('span', { class: 'hs-bw-tag' }, '→'),
          num(sel, 'x1', '终点 X'), num(sel, 'z1', '终点 Z'),
          button(single ? '恢复跨层' : '选本层', () => {
            if (single) sel = { ...sel, scope: 'all' };
            else selectPlane(visible);
            render();
          }, 'subtle', { 'data-bw-select': 'floor', 'aria-pressed': String(single) })),
        line(`${scopeName} · 选区 ${rect.cols}×${rect.rows}，命中 ${picked.length} 件`),
        row(
          button('左右镜像', () => {
            if (!picked.length) return;
            const mirrored = buildMirrorSelection(picked, rect, 'x');
            const rest = list.filter((entry) => !picked.includes(entry));
            commit([...rest, ...mirrored]);
          }, 'subtle', { 'data-bw-op': 'mirror', disabled: !picked.length || !editable() }),
          button('上下镜像', () => {
            if (!picked.length) return;
            const mirrored = buildMirrorSelection(picked, rect, 'z');
            const rest = list.filter((entry) => !picked.includes(entry));
            commit([...rest, ...mirrored]);
          }, 'subtle', { 'data-bw-op': 'mirrorz', disabled: !picked.length || !editable() }),
          button('复制到 +2 格', () => {
            if (!picked.length) return;
            commit([...list, ...buildCopy(picked, { dx: 2, dz: 0 })]);
          }, 'subtle', { 'data-bw-op': 'copy', disabled: !picked.length || !editable() }),
          button('复制到上一层', () => {
            if (!picked.length) return;
            commit([...list, ...buildCopy(picked, { dx: 0, dz: 0, dlevel: 1 })]);
          }, 'subtle', { 'data-bw-op': 'copyup', disabled: !picked.length || !editable() || picked.some(e => yardLevel(e) >= MAX_YARD_LEVEL) }))),
      // 3 楼层与屋顶独立显隐
      section('楼层与屋顶显隐',
        row(...layers.floors.map((floor) => button(`${floor.name} ${floor.count}`, () => {
          const current = showFloors || layers.floors.map((f) => f.level);
          showFloors = current.includes(floor.level) ? current.filter((value) => value !== floor.level) : [...current, floor.level];
          render();
        }, showFloors && !showFloors.includes(floor.level) ? 'subtle' : '', { 'data-bw-floor': String(floor.level), 'aria-pressed': String(!showFloors || showFloors.includes(floor.level)) })),
          button(`${showRoofs ? '隐藏' : '显示'}屋顶 (${layers.roofs})`, () => { showRoofs = !showRoofs; render(); }, 'subtle', { 'data-bw-roofs': showRoofs ? '1' : '0', 'aria-pressed': String(showRoofs) })),
        line(`当前显示 ${visible.length} / ${list.length} 件；3D 场景里的屋顶显隐在装修模式的「屋顶」开关，这里同步的是清单`)),
      // 4 结构错误高亮
      section(issues.ok ? '结构检查' : '结构检查 · 需要调整',
        buildSupportMap(rect, visible, issues)),
      // 5 楼层锁定与工作平面
      section('楼层锁定与工作平面',
        row(...Array.from({ length: MAX_YARD_LEVEL + 1 }, (_, level) => button(buildWorkPlane(level).name, () => {
            layer = level;
            if (single) selectPlane(visible);
            render();
          }, level === layer ? '' : 'subtle', { 'data-bw-layer': String(level), 'aria-pressed': String(level === layer) })),
          h('span', { class: 'hs-muted hs-bw-tag' }, plane.label)),
        line(single ? '当前只框选' + plane.name + '。选择其他工作平面会重新选中该层。' : plane.line)),
      // 6 三套材料语言（走既有 swatch）
      section('材料语言',
        row(...BUILD_MATERIAL_SETS.map((set) => button(`${set.name} ${materials.rows.find((r) => r.id === set.id)?.count || 0}`, () => {
          if (!picked.length) return;
          const patched = picked.map(entry => buildMaterialPatch(entry, set.id)).filter(Boolean);
          const rest = list.filter(entry => !picked.includes(entry));
          commit([...rest, ...patched]);
        }, 'subtle', { 'data-bw-material': set.id, disabled: !picked.length || !editable() }))),
        line(picked.length ? `${scopeName} · 只给选中的 ${picked.length} 件换色。` : '未选中构件。请在平面图框选，或点击「选本层」。'),
        h('details', { class: 'hs-bw-details' }, h('summary', {}, '换色和旧蓝图'), line('换色沿用原件，不新增构件 id。旧蓝图、未使用的库存都保持原样。'))),
      // 7 示例蓝图（可拆解）
      section('示例蓝图',
        ...BUILD_BLUEPRINTS.map(blueprint => {
          const site = blueprintSite(blueprint.id, { x: rect.x0, z: rect.z0 });
          const amount = site && quoteBuildChange(decor, [...list, ...site.parts]);
          const hint = !site ? '这片岛上没有足够的连续空地' : !amount.ok ? amount.error :
            `起点 (${site.x}, ${site.z}) · ${site.parts.length} 件 · ${amount.cost ? '补购 ' + fmt(amount.cost) + ' 噗灵' : '仓库已备齐'}`;
          return row(h('span', { class: 'hs-bw-tag' }, blueprint.name), line(hint),
            button('从地面搭建', () => {
              if (!site || !current()) return;
              const next = [...list];
              let rejected = 0;
              for (const part of blueprintEntries(blueprint.id, site)) {
                const trial = [...next, part];
                if (check(trial).ok) next.push(part);
                else rejected++;
              }
              if (rejected) { ui.toast(`${rejected} 件不符合结构要求，保留原布局和库存`, { kind: 'warn' }); return; }
              commit(next);
            }, 'subtle', { 'data-bw-blueprint': blueprint.id, disabled: !site || !editable() || !amount.ok }));
        }),
        line(blueprintSteps('hut').note)),
      // 8 居民使用建筑
      section('居民会怎么用',
        line(use.line),
        ...use.uses.map((useItem) => line(`· ${useItem.name}：${useItem.act} —— 「${useItem.line}」`)),
        line(use.note)),
      // 9 作品包只读预览
      section('作品包（只读）',
        row(button('打包当前作品', () => {
          pack = buildWorkPack(list, Object.fromEntries(layers.floors.map((floor) => [String(floor.level), floor.count])), { title: '海风岛作品', at: 0 });
          render();
        }, 'subtle', { 'data-bw-pack': 'make' }),
        pack && button('清掉预览', () => { pack = null; render(); }, 'subtle', { 'data-bw-pack': 'clear' })),
        preview ? line(preview.line) : line('打包只读预览：不会写入存档，也不替换当前布局。'),
        preview && preview.ok ? h('div', { class: 'hs-bw-pack-list' },
          ...preview.entries.slice(0, 40).map((entry) => line(`${entry.id} (${entry.gx}, ${entry.gz}) ${entry.level + 1}F`))) : null,
        preview && preview.note ? line(preview.note) : null),
      // 10 竣工目标
      section(`竣工目标 ${goals.done}/${goals.goals.length}`,
        line(goals.line),
        ...goals.goals.map((goal) => line(`${goal.ok ? '✔' : '·'} ${goal.text}`)),
        goals.theme ? line(`主题：${goals.theme.name} —— ${goals.theme.tip}`) : null,
        line(goals.photoTask),
        line(goals.visitor),
        line(goals.note)),
    );
  };
  render();
  const off = bus.on('stateReplaced', () => { if (S !== identity) modal?.close(true); });
  const wbBack = ui._pendingModalBack; if (wbBack) ui._pendingModalBack = null;
  const modal = ui.modal(body, { ribbon: '建造工作台', cls: 'live-modal', onBack: wbBack?.onBack, backLabel: wbBack?.backLabel, onClose: () => { closed = true; off?.(); } });
  return modal;
}

export function installHomesteadUI(game, ui) {
  let panel = null, panelBack = null, body = null, view = 'kitchen', preview = null, viewCleanup = null, kitchenContext = {}, ranchContext = {}, tableContext = {};
  let selectedRecipe = 'egg_custard', query = '', filter = 'all', count = 1, variant = 'plain', prime = false;
  let serial = 0, destroyed = false, stateGeneration = 0;
  const sessionId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const secondaryPanels = new Set();
  const animalNameDrafts = new Map();
  let activeAnimalActivity = null, lastRenderedView = '';
  const walkHUD = mountAnimalWalkHUD(game, ui);
  const state = () => rules.ensureHomestead(S, Date.now());
  const notify = (message, warn = false) => message && ui.toast(message, { kind: warn ? 'warn' : 'quest', life: 2600 });
  const available = (id) => rules.availableIngredient(S, id);
  const orders = () => rules.getHomesteadOrders(S, Date.now());
  const goBuild = (furnitureId, zone) => { panel?.close(true); if (typeof furnitureId === 'string') game.homesteadWorld?.buildFurniture?.(furnitureId, zone); else game.homesteadWorld?.buildRanch?.(); };
  const farmTarget = cropId => {
    const world = game.homesteadWorld, target = world?.getIngredientTarget?.(cropId);
    if (target?.status !== 'occupied' || target.fruit) return target;
    const field = selectFieldTarget(world.getFieldTargets?.(), { action: 'harvest', fruit: false, from: game.town?.zone === 'home' ? game.town.pos : null });
    if (!field) return target;
    return { ...target, status: 'rotate', field, label: `先收${field.name}腾一块田`,
      detail: `田都种满了。先亲手收好成熟的${field.name}，空出的田就能种${CROP[cropId].name}。` };
  };
  const goFarm = (options = {}) => {
    const target = options.cropId && farmTarget(options.cropId);
    if (target && ['missing', 'occupied'].includes(target.status)) { goBuild(target.fruit ? 'bigplot' : 'plot', 'home'); return; }
    panel?.close(true);
    (game.homesteadWorld?.visitFarm || game.homesteadWorld?.visitRanch)?.(target?.field ? { target: target.field } : options);
  };
  const farmLabel = target => target && ['missing', 'occupied'].includes(target.status) ? `去准备${target.fruit ? '果树田' : '田地'}` : target?.label;
  const VIEW_NAMES = { kitchen: '烹饪', ranch: '牧场', pantry: '冰箱', book: '手账', tea: '招待', table: '餐桌', prep: '备餐' };
  const viewHistory = [];
  const goView = next => { if (next !== view) viewHistory.push(view); view = next; render(); };
  const inviteWalk = (id, animalModal) => {
    const source = S;
    if (destroyed || !state().animals.some(animal => animal.id === id)) return;
    animalModal?.close(true); panel?.close(true);
    if (S === source) game.homesteadWorld?.startAnimalWalk?.(id);
  };
  const walkButton = (id, disabled, animalModal) => {
    const source = S;
    const control = button('一起散步', () => { if (S === source && control.isConnected) inviteWalk(id, animalModal); }, 'subtle', { disabled, 'data-animal-walk-start': id });
    return control;
  };
  // 路况只刷新当前文字和按钮，不重新绘制输入框，也不把临时导航状态写入存档。
  const animalRouteUI = (id, animalModal) => {
    const source = S, control = walkButton(id, true, animalModal);
    const notice = h('p', { class: 'hs-notice bento-stat-bar', 'data-animal-route': id });
    const update = () => {
      if (destroyed || S !== source) return;
      const home = rules.getAnimalHousing(S).assignments[id];
      const space = game.homesteadWorld?.getAnimalSpaceStatus?.(id);
      control.disabled = !home || (typeof space?.canWalk === 'boolean' ? !space.canWalk : space?.status === 'blocked');
      const show = space?.status === 'blocked' || ['searching', 'returning'].includes(space?.routeState);
      const message = show ? `${space.message || ''}${space.status === 'blocked' && space.canWalk ? ' 也可以邀请它一起散步。' : ''}` : '';
      if (notice.textContent !== message) notice.textContent = message;
      notice.style.display = show ? '' : 'none';
    };
    update();
    return { control, notice, update };
  };
  const saveChanged = (result, persist = false) => {
    if (persist) save(); bus.emit('homesteadChanged', result); bus.emit('coins', S.coins, result?.coins || 0);
    ui.refreshReap?.();
  };
  function useIngredients(action, options) {
    const owner = panel, source = S, generation = stateGeneration, before = view;
    return withMealReserve(ui, source, action, {
      isCurrent: () => owner && panel === owner && view === before && !destroyed && source === S && generation === stateGeneration,
      onChange: message => { notify(message); render(); },
      commit: () => act(action, options),
    });
  }
  function feedbackFor(action, result) {
    if (action.type !== 'collect') return result.message;
    const products = Object.entries(result.collected || {}).map(([id, n]) => `${itemName(id)} ×${n}`);
    const prep = getMealPrep(S);
    const hint = prep?.ready ? ` · ${prep.name}备齐了` : '';
    return products.length ? `已收好${products.join('、')}${hint}` : result.message;
  }
  function act(action, { silent = false, redraw = true } = {}) {
    const result = applyHomesteadAction({ requestId: `hs-ui-${sessionId}-${++serial}`, ...action }, Date.now());
    if (!result.ok) {
      if (!silent) notify(result.message || '这一步暂时无法完成', true);
      return result;
    }
    const ranch = action.type === 'tutorial';
    if (ranch || action.type === 'cookFinish' || action.type === 'quickCook') {
      const key = ranch ? 'ranch' : 'homeCooking';
      S.tut ||= {};
      S.tut[key] = Math.max(Number(S.tut[key]) || 0, ranch ? 3 : 2);
      save();
    }
    saveChanged({ ...action, ...result, action: action.type });
    if (result.marks) queueMicrotask(() => life.markToast(result));
    if (!silent) {
      audio.sfx('pop');
      if (!ranch) notify(feedbackFor(action, result));
    }
    if (redraw && panel) render();
    return result;
  }
  function resetView(persist = true) { viewCleanup?.(persist); viewCleanup = null; preview?.dispose(); preview = null; }
  function secondary(content, options = {}) {
    let current, alive = true; const source = S, generation = stateGeneration;
    const isCurrent = () => alive && source === S && generation === stateGeneration;
    content.addEventListener('click', event => { if (!isCurrent()) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
    content.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const row = e.target?.closest?.('.hs-actions, .hs-dish-action-row');
      if (!row || !content.contains(row)) return;
      const btns = [...row.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true }); audio.sfx('tab');
    });
    current = ui.modal(content, { ...options, cls: `hs-small-modal ${options.cls || ''}`, onClose: () => { alive = false; content.querySelectorAll('button').forEach(el => { el.disabled = true; }); secondaryPanels.delete(current); options.onClose?.(); } });
    current.isCurrent = isCurrent;
    current.veil.classList.add('homestead-veil'); secondaryPanels.add(current); return current;
  }
  function show(next = 'kitchen') {
    if (destroyed) return;
    viewHistory.length = 0; view = next;
    if (!panel) {
      if (ui._pendingModalBack) { panelBack = ui._pendingModalBack; ui._pendingModalBack = null; }
      body = h('div', {
        class: 'hs-app', 'data-homestead': 'true',
        onkeydown: e => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const list = e.target?.closest?.('.hs-recipe-list');
            if (!list || !body.contains(list)) return;
            const btns = [...list.querySelectorAll('button:not(:disabled)')];
            const idx = btns.indexOf(e.target?.closest?.('button'));
            if (idx < 0 || btns.length < 2) return;
            e.preventDefault();
            const target = btns[(idx + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length];
            target?.focus({ preventScroll: true });
            target?.click();
            return;
          }
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          const filterRow = e.target?.closest?.('.hs-filters');
          if (filterRow && body.contains(filterRow)) {
            const btns = [...filterRow.querySelectorAll('button:not(:disabled)')];
            const idx = btns.indexOf(e.target?.closest?.('button'));
            if (idx < 0 || btns.length < 2) return;
            e.preventDefault();
            const target = btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length];
            target?.focus({ preventScroll: true });
            target?.click();
            return;
          }
          const row = e.target?.closest?.('.hs-actions, .hs-cook-actions, .hs-process, .hs-placed-row, .hs-guest-list, .hs-dish-grid');
          if (!row || !body.contains(row)) return;
          const btns = [...row.querySelectorAll('button:not(:disabled)')];
          const idx = btns.indexOf(e.target?.closest?.('button'));
          if (idx < 0 || btns.length < 2) return;
          e.preventDefault();
          btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true }); audio.sfx('tab');
        },
      });
      panel = ui.modal(body, { cls: 'homestead-modal', skipTutorial: true, onBack: panelBack?.onBack, backLabel: panelBack?.backLabel, onClose: () => { resetView(); viewHistory.length = 0; panel = body = null; panelBack = null; } });
      panel.veil.classList.add('homestead-veil');
    }
    render();
  }
  function nav(next, label) { return button(label, () => { viewHistory.length = 0; view = next; render(); }, view === next ? 'selected' : '', { 'aria-pressed': view === next, 'data-hs-nav': next }); }
  function render() {
    if (!body || destroyed) return;
    const sameView = lastRenderedView === view;
    const prevScroll = sameView ? (body.querySelector?.('.hs-scroll:not(.hs-recipe-list):not(.hs-recipe-info)')?.scrollTop || 0) : 0;
    const prevRecipeScroll = sameView ? (body.querySelector?.('.hs-recipe-list')?.scrollTop || 0) : 0;
    const prevInfoScroll = sameView ? (body.querySelector?.('.hs-recipe-info')?.scrollTop || 0) : 0;
    const prevDisclosures = sameView ? [...(body.querySelectorAll?.('details.hs-disclosure') || [])].map(d => d.open) : [];
    const activeEl = body.contains?.(document.activeElement) ? document.activeElement : null;
    const prevNavAttr = activeEl?.dataset?.hsNav || null;
    const prevFocusIdx = sameView && activeEl && !prevNavAttr ? [...(body.querySelectorAll?.('button:not(:disabled), input, [tabindex="0"]') || [])].indexOf(activeEl) : -1;
    lastRenderedView = view;
    body.dataset.hsView = view;
    resetView(); rules.advanceHomestead(S, Date.now());
    const hs = state();
    const isWelcome = !hs.tutorial;
    body.dataset.hsWelcome = String(isWelcome);
    panel?.modal?.toggleAttribute?.('data-hs-welcome', isWelcome);
    if (panel) panel.onEscape = () => {
      if (view === 'kitchen' && !hs.cooking && (query || filter !== 'all')) { query = ''; filter = 'all'; render(); body?.querySelector?.('.hs-search')?.focus({ preventScroll: true }); return true; }
      if (viewHistory.length > 0) { view = viewHistory.pop(); render(); body?.querySelector?.('.hs-nav button.selected')?.focus({ preventScroll: true }); return true; }
      return false;
    };
    const navBar = h('nav', { class: 'hs-nav', 'aria-label': '牧场与厨房', hidden: isWelcome }, nav('kitchen', '烹饪'), nav('ranch', '牧场'), nav('pantry', `冰箱 · ${Object.values(hs.dishes).reduce((a, b) => a + b, 0)}`), nav('book', '手账'), nav('tea', '招待'), (view === 'table' || (tableContext.surface && surfaces().some(t => t.id === tableContext.surface))) && nav('table', '餐桌'), hs.prep && nav('prep', '备餐'));
    navBar.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const btns = [...navBar.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      const nextBtn = btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length];
      nextBtn.click();
      body?.querySelector?.(`[data-hs-nav="${nextBtn.dataset.hsNav}"]`)?.focus({ preventScroll: true });
    });
    body.replaceChildren(h('header', { class: 'hs-header' }, h('div', {}, h('span', { class: 'hs-eyebrow' }, '暖暖的生活手账'), h('h2', {}, isWelcome ? '开启家园牧场与厨房' : view === 'ranch' ? '我的家园牧场' : view === 'pantry' ? '我的小冰箱' : view === 'book' ? '料理手账' : view === 'tea' ? '一桌好时光' : view === 'table' ? '我的餐桌' : view === 'prep' ? '我的备餐清单' : '暖暖小厨房')), h('div', { class: 'hs-actions' }, !isWelcome && viewHistory.length > 0 && button(`← 返回${VIEW_NAMES[viewHistory.at(-1)] || '上一页'}`, () => { view = viewHistory.pop(); render(); body?.querySelector?.('.hs-nav button.selected')?.focus({ preventScroll: true }); }, 'subtle', { 'data-hs-view-back': '' }), button('玩法指引', () => ui.tutorial?.(view === 'ranch' ? 'ranch' : 'homeCooking', true, { panel }), 'subtle', { 'data-hs-tutorial': view === 'ranch' ? 'ranch' : 'homeCooking' }), h('span', { class: 'hs-purse' }, `${fmt(S.coins || 0)} 噗灵`))),
      ...(isWelcome ? [] : [navBar]));
    if (isWelcome) { renderWelcome(); return; }
    if (view === 'kitchen' && hs.cooking) { renderCooking(); return; }
    if (view === 'ranch') renderRanch();
    else if (view === 'pantry') renderPantry();
    else if (view === 'book') renderBook();
    else if (view === 'tea') renderTea();
    else if (view === 'table') renderTable();
    else if (view === 'prep') renderPrep();
    else renderKitchen();
    if (prevNavAttr) body.querySelector?.(`[data-hs-nav="${prevNavAttr}"]`)?.focus({ preventScroll: true });
    if (sameView) {
      if (prevScroll) { const sc = body.querySelector?.('.hs-scroll:not(.hs-recipe-list):not(.hs-recipe-info)'); if (sc) sc.scrollTop = prevScroll; }
      if (prevRecipeScroll) { const rl = body.querySelector?.('.hs-recipe-list'); if (rl) rl.scrollTop = prevRecipeScroll; }
      if (prevInfoScroll) { const ri = body.querySelector?.('.hs-recipe-info'); if (ri) ri.scrollTop = prevInfoScroll; }
      if (prevDisclosures.length) [...(body.querySelectorAll?.('details.hs-disclosure') || [])].forEach((d, i) => { if (prevDisclosures[i]) d.open = true; });
      if (prevFocusIdx >= 0 && (!document.activeElement || document.activeElement === document.body)) {
        const focusables = [...(body.querySelectorAll?.('button:not(:disabled), input, [tabindex="0"]') || [])];
        focusables[Math.min(prevFocusIdx, focusables.length - 1)]?.focus({ preventScroll: true });
      }
    }
  }
  const usable = id => available(id) + (rules.PANTRY[`${id}_prime`] ? available(`${id}_prime`) : 0);
  const { ranchLife: life, renderWelcome, renderPrep, renderRanchJournal, roundButton, supplies, adoptionOptions, showProducer, showRehome, surfaces, renderPantry, renderTable, renderTea, renderBook, openDishActions } = createHomesteadViews({
    game, ui, rules, h, fmt, button, small, title, itemName, safeDish, dishIcon, animalIcon, QUALITY, state, notify, available, usable, orders, goBuild, goFarm, farmTarget, goView, act, useIngredients, secondary,
    render: () => render(), show: (next) => show(next), openAnimalActivity, openAnimalActions,
    openTea: (context) => api.openTea(context), openTable: (context) => api.openTable(context),
    selectRecipe: (id, nextVariant = 'plain') => { selectedRecipe = id; variant = nextVariant; query = ''; filter = 'all'; count = 1; },
    get body() { return body; }, get panel() { return panel; }, get panelBack() { return panelBack; }, set panelBack(v) { panelBack = v; },
    get view() { return view; }, get destroyed() { return destroyed; }, get stateGeneration() { return stateGeneration; },
    get kitchenContext() { return kitchenContext; }, set kitchenContext(v) { kitchenContext = v; },
    get ranchContext() { return ranchContext; }, set ranchContext(v) { ranchContext = v; },
    get tableContext() { return tableContext; }, set viewCleanup(fn) { viewCleanup = fn; },
  });
  const recipeNeeds = (recipe, kind = 'plain') => {
    const needs = new Map(); for (const [id, n] of rules.recipeCost(recipe.id, kind)) needs.set(id, (needs.get(id) || 0) + n);
    return [...needs];
  };
  const recipeMissing = (recipe, kind = 'plain', number = 1) => recipeNeeds(recipe, kind).filter(([id, amount]) => usable(id) < amount * number);
  const canMake = (recipe, kind = 'plain') => Math.min(5, ...recipeNeeds(recipe, kind).map(([id, n]) => Math.floor(usable(id) / n)));
  function ingredientSource(id) {
    if (rules.PANTRY[id]) {
      const dairy = id === 'cheese' || id === 'yogurt';
      if (dairy && usable('milk') >= (id === 'cheese' ? 2 : 1)) return { label: '去加工鲜奶', action: () => {
        goView('pantry');
        body?.querySelector('.hs-process')?.scrollIntoView({ block: 'nearest' });
      } };
      const product = dairy ? 'milk' : id;
      const sources = animalCarePlan(S).rows.filter(row => row.product === product);
      const ready = sources.find(row => row.ready);
      if (ready) return { label: `收取${ready.name}的${itemName(product)}`, action: () => openAnimalActivity(ready.id, 'collect') };
      const source = sources.find(row => row.housed) || sources[0];
      const producer = rules.ANIMALS.find(animal => animal.product === product);
      return { label: source ? `去照料${source.name}` : `看${producer?.name || '伙伴'}入住条件`,
        action: () => showProducer(product, source?.id) };
    }
    const target = farmTarget(id);
    return { label: farmLabel(target) || (FRUIT[id] ? '去家园果园' : '去家园农田'), action: () => goFarm({ fruit: !!FRUIT[id], cropId: id }) };
  }
  function renderKitchen() {
    const hs = state(), todayOrders = orders();
    const version = recipe => recipe.id === selectedRecipe ? variant : hs.prep?.recipe === recipe.id ? hs.prep.variant : 'plain';
    const { search, side, show } = recipeSidebar({
      button, icon: dishIcon, name: itemName, usable, query,
      pick(row) { select(row); renderKitchenList(); },
      selectFilter(id) { filter = id; renderKitchenList(); },
      updateQuery(value) {
        if (query === value) return;
        query = value;
        renderKitchenList();
      },
    });
    const detail = h('section', { class: 'hs-recipe-detail' });
    body.append(h('div', { class: 'hs-kitchen' }, side, detail));

    function select({ recipe, variant: next }) {
      selectedRecipe = recipe.id;
      variant = next;
      count = 1;
    }

    function renderKitchenList() {
      const rows = kitchenRecipes(S, { query, filter, orders: todayOrders, variantFor: version, missingFor: recipeMissing, name: itemName });
      if (rows.length && !rows.some(row => row.recipe.id === selectedRecipe)) select(rows[0]);
      show(rows, selectedRecipe, filter);
      if (rows.length) return renderDetail();
      preview?.dispose();
      preview = null;
      detail.replaceChildren(h('div', { class: 'hs-empty' }, panelArt('empty-plate'), h('h3', {}, '换一道心仪的料理吧'),
        small(query ? '试试更短的菜名或食材，也可以清空筛选。' : '可以切回全部菜谱，看看还需要哪些食材。'),
        button('查看全部菜谱', () => {
          query = search.value = '';
          filter = 'all';
          renderKitchenList();
          search.focus({ preventScroll: true });
        }, 'primary')));
    }

    function renderDetail() {
      preview?.dispose(); preview = null;
      const sameDish = detail.querySelector('[data-dish-preview]')?.dataset.dishPreview === selectedRecipe;
      const prevDetailScroll = sameDish ? detail.querySelector('.hs-recipe-info')?.scrollTop || 0 : 0;
      const ae = globalThis.document?.activeElement;
      const prevDetailFocus = ae && detail.contains?.(ae)
        ? (ae.dataset?.bistroRecipe ? `[data-bistro-recipe="${ae.dataset.bistroRecipe}"]`
          : ae.dataset?.cookPrime !== undefined ? '[data-cook-prime]'
          : ae.dataset?.cookFavorite ? `[data-cook-favorite="${ae.dataset.cookFavorite}"]`
          : ae.matches?.('.hs-check input') ? '.hs-check input'
          : ae.matches?.('.hs-quick select') ? '.hs-quick select' : '') : '';
      const recipe = rules.RECIPE[selectedRecipe] || rules.RECIPES[0], unlocked = rules.recipeUnlock(S, recipe.id);
      const times = hs.history[recipe.id] || 0, learned = times > 0 || (hs.book[recipe.id]?.count || 0) > 0;
      const max = canMake(recipe, variant); count = Math.min(count, Math.max(1, max));
      const missing = recipeMissing(recipe, variant, count), reason = !unlocked.ok ? unlocked.reason : !max ? `还缺${recipeMissing(recipe, variant).map(([id]) => itemName(id)).join('、')}` : '';
      const isFavorite = hs.favorites.includes(recipe.id);
      const material = rules.getCookingPreview(S, recipe.id, variant, prime, learned ? count : 1);
      const materialNotice = material.ok && h('div', { class: 'hs-notice bento-row-card', 'data-cook-material-preview': '', 'aria-live': 'polite' },
        h('strong', {}, `${learned && count > 1 ? `快捷 ${count} 份备料` : '本次备料'} · 原料品质 +${material.materialBonus}`),
        small(material.inputs.map(({id, count: n}) => `${itemName(id)} ×${n}`).join('、')),
        learned && small(`快捷预计：${QUALITY[material.quality]} · 沿用最好技法 ${material.mastery.technique}/40`),
        small(learned && count > 1 ? '亲手制作每次做 1 份，按当次操作决定品质。' : '对准火候与时机，普通食材也能做出精致料理。优选食材可补助品质。'));
      const stage = h('div', { class: 'hs-stage', 'data-dish-preview': recipe.id });
      const amountPicker = learned && times >= 3 && h('select', {
        'aria-label': '快捷制作份数', onchange: e => { count = Number(e.target.value); renderDetail(); },
      }, [1, 2, 3, 4, 5].map(n => h('option', { value: n, selected: count === n, disabled: n > max }, `${n} 份`)));
      const hand = button('亲手制作 · 24秒', () => {
        useIngredients({ type: 'cookStart', recipe: recipe.id, variant, preferPrime: prime });
      }, 'primary', { disabled: !unlocked.ok || !max });
      const quick = learned && button('快捷制作', async () => {
        const result = await useIngredients({ type: 'quickCook', recipe: recipe.id, count, variant, preferPrime: prime }, { redraw: false });
        if (result?.ok) { viewHistory.length = 0; view = 'pantry'; render(); }
      }, '', { disabled: !unlocked.ok || !max || missing.length > 0 });
      const actions = h('div', { class: 'hs-cook-actions' }, hand,
        learned && h('div', { class: 'hs-quick' }, amountPicker, quick));
      const plan = button(hs.prep?.recipe === recipe.id && hs.prep.variant === variant ? '查看备餐清单' : '追踪这一份备餐', () => {
        const same = state().prep?.recipe === recipe.id && state().prep.variant === variant;
        if (same || act({ type: 'planRecipe', recipe: recipe.id, variant }, { redraw: false }).ok) goView('prep');
      }, 'subtle', { 'data-plan-recipe': recipe.id });
      const order = todayOrders.find(item => item.recipe === recipe.id && !item.done);
      const price = rules.dishPrice(recipe.id, 'normal', variant);
      const stock = learned ? `现有食材可做 ${max === 5 ? '至少5' : max} 份${times < 3 ? ` · 再做${3 - times}次开放批量` : ''}` : '首次完成解锁快捷 · 做满3次可批量';
      const stars = S.shops?.bistro?.stars;
      const score = typeof stars === 'number' ? stars : Object.values(stars || {}).reduce((a, b) => a + (Number(b) || 0), 0);
      const linked = [['pumpkin_soup', '南瓜汤'], ['egg_sandwich', '三明治'], ['cheese_pumpkin', '芝士焗南瓜']];
      const info = h('div', { class: 'hs-recipe-info hs-scroll' },
        h('div', { class: 'hs-detail-heading' }, h('div', {}, h('h3', {}, recipe.name), small(METHOD[recipe.method])),
          button(isFavorite ? '已收藏' : '收藏', () => act({ type: 'favorite', recipe: recipe.id, value: !isFavorite }), `hs-favorite ${isFavorite ? 'selected' : ''}`,
            { 'aria-pressed': String(isFavorite), 'data-cook-favorite': recipe.id })),
        reason && h('p', { class: 'hs-notice', role: 'status' }, reason),
        h('div', { class: 'hs-ingredients' }, recipeNeeds(recipe, variant).map(([id, amount]) => ingredientLine(id, amount * count))),
        plan,
        recipe.milkOption && h('label', { class: 'hs-check' }, h('input', { type: 'checkbox', checked: variant === 'milky', onchange: e => {
          variant = e.target.checked ? 'milky' : 'plain';
          if (filter === 'one' || filter === 'ready') filter = 'all';
          renderKitchenList();
        } }), '加一份鲜奶 · 奶香变体'),
        h('label', { class: 'hs-check' }, h('input', { type: 'checkbox', checked: prime, 'data-cook-prime': '', onchange: e => { prime = e.target.checked; renderDetail(); } }), '优先使用优选食材'),
        materialNotice, small(stock),
        h('div', { class: 'hs-price-line' }, '成品售价参考 ', h('strong', {}, `${fmt(price)} 起`), order && ` · 今日请求另加 ${order.bonus} 噗灵`),
        small(recipe.desc), recipe.story && h('p', { class: 'hs-lore-story' }, recipe.story),
        h('div', { class: 'hs-notice', 'data-bistro-kitchen-link': String(score) },
          h('strong', {}, `奇妙料理屋联动 · 当前 ${score}★`), small('试试把料理屋的同款味道端上家里的餐桌。'),
          h('div', { class: 'hs-actions hs-bistro-actions' }, linked.map(([id, label]) =>
            button(label, () => { selectedRecipe = id; count = 1; variant = 'plain'; query = search.value = ''; filter = 'all'; renderKitchenList(); },
              `subtle ${selectedRecipe === id ? 'selected' : ''}`, { 'data-bistro-recipe': id, 'aria-pressed': String(selectedRecipe === id) })))));
      const caption = h('div', { class: 'hs-preview-caption' }, h('span', {}, !unlocked.ok ? '待解锁' : max ? '可制作' : `缺 ${missing.length} 种`),
        button('转一转', () => preview?.rotate(), 'subtle', { 'aria-label': '转一转' }));
      detail.replaceChildren(h('div', { class: 'hs-preview-column' }, stage, caption, actions), info);
      if (prevDetailScroll) info.scrollTop = prevDetailScroll;
      if (prevDetailFocus && (!globalThis.document?.activeElement || globalThis.document.activeElement === globalThis.document?.body)) {
        detail.querySelector?.(prevDetailFocus)?.focus?.({ preventScroll: true });
      }
      preview = makePreview(stage, recipe.id, { variant });
    }
    renderKitchenList();
  }
  function ingredientLine(id, required) {
    const have = usable(id), enough = have >= required;
    const source = enough ? null : ingredientSource(id);
    return h('div', { class: `hs-ingredient bento-row-card ${enough ? '' : 'missing'}`.trim() }, h('span', {}, itemName(id)), h('strong', {}, `${Math.min(have, 99999)} / ${required}`), !enough && h('div', { class: 'hs-ingredient-source' }, h('small', {}, rules.PANTRY[id]?.source || '在家园种植后收获'), button(source.label, source.action, 'subtle')));
  }

  function renderCooking() {
    const task = state().cooking, recipe = rules.RECIPE[task.recipe], source = S, generation = stateGeneration;
    let alive = true, finishing = false;
    const current = () => alive && !destroyed && source === S && generation === stateGeneration && view === 'kitchen' && state().cooking?.id === task.id;
    const host = h('div', { class: 'hs-cook-play-host' }); body.append(host);
    const progress = snapshot => {
      if (!current()) return false;
      const result = rules.performHomestead(S, { type: 'cookStep', taskId: task.id, ...snapshot }, Date.now());
      if (result.ok) save();
      return result.ok;
    };
    const player = mountCookingPlay(host, {
      task, recipe, isCurrent: current, onProgress: progress,
      makePreview: (target, id, options) => { preview = makePreview(target, id, options); return preview; },
      onFinish: () => {
        if (!current() || finishing) return { ok: false, message: '这份料理已经收好啦。' };
        finishing = true;
        const result = act({ type: 'cookFinish', taskId: task.id }, { redraw: false });
        if (result.ok) { viewHistory.length = 0; view = 'pantry'; render(); } else finishing = false;
        return result;
      },
      onCancel: async () => {
        if (!current()) return false;
        const yes = await ui.confirm('收好这份备料？', '取消后，预留的食材会全部恢复可用。本次操作进度会清除。', '收好食材');
        if (!yes || !current()) return false;
        return act({ type: 'cookCancel', taskId: task.id }).ok;
      },
    });
    viewCleanup = (persist = true) => { player.dispose(persist); alive = false; };
  }

  function activityOutcome(animal, mode, result) {
    const product = rules.ANIMAL[animal.kind].product;
    const prep = getMealPrep(S);
    const row = animalCarePlan(S, [animal]).rows[0];
    const message = feedbackFor({ type: mode }, result);
    if (mode === 'collect' && prep?.rows.some(item => item.id === product || product === 'milk' && ['yogurt', 'cheese'].includes(item.id))) {
      return { message, hint: `${prep.name} · 已备 ${prep.cur}/${prep.need} 份原料`, nextLabel: '查看备餐', next: 'prep' };
    }
    const next = row.housed && ['pet', 'feed', 'collect'].includes(row.action) && row.action !== mode ? row.action : null;
    const nextLabel = ({ pet: '接着梳毛', feed: '接着喂食', collect: '接着收取' })[next];
    return { message, hint: careHint(row), nextLabel, next };
  }
  function openAnimalActivity(id, mode = 'pet') {
    if (destroyed || !['pet', 'feed', 'collect'].includes(mode)) return;
    const animal = state().animals.find(a => a.id === id);
    if (!animal) { notify('这位伙伴已经离开，看看其他伙伴吧'); return; }
    if (mode === 'feed' && (!available('feed') || animal.feed >= 4)) { notify(!available('feed') ? '饲料用完啦，可以用小麦制作或先添免费草料。' : '待用料槽已经装满普通饲料啦。'); return; }
    const ready = animal.ready + animal.readyPrime;
    if (mode === 'collect' && !ready) { notify('伙伴还在慢慢准备，产物就绪后再来吧。'); return; }
    activeAnimalActivity?.close(true);
    const source = S, generation = stateGeneration;
    let modal, settled = false, next = null;
    const current = () => !destroyed && source === S && generation === stateGeneration && (!modal || (modal.isCurrent() && activeAnimalActivity === modal)) && state().animals.some(a => a.id === id);
    const activity = createAnimalActivity({ animal: { ...animal }, iconUrl: animalIcon(animal.kind, animal.look), mode,
      productName: itemName(rules.ANIMAL[animal.kind].product), count: ready,
      alreadyCared: animal.petDay === rules.homesteadDay(Date.now()), isCurrent: current,
      onDone: () => modal?.close(true),
      onNext: () => {
        if (!settled || !next || !current()) return;
        modal.close(true);
        if (next === 'prep') { if (getMealPrep(S)) show('prep'); return; }
        openAnimalActivity(id, next);
      },
      onCommit: () => {
        if (!current() || settled) return { ok: false, message: '这次互动已结束，可以重新看看伙伴。' };
        const result = act({ type: mode, animalId: id, ...(mode === 'feed' ? { count: 1 } : mode === 'pet' ? { manual: true } : {}) }, { redraw: false, silent: true });
        if (!result.ok) return result;
        settled = true;
        audio.sfx('pop');
        const live = state().animals.find(a => a.id === id);
        if (!live || !current()) return result;
        const outcome = activityOutcome(live, mode, result);
        next = outcome.next;
        return { ...result, ...outcome };
      },
    });
    modal = secondary(activity.element, { cls: 'hs-play-modal', onClose: () => {
      activity.dispose(); if (activeAnimalActivity === modal) activeAnimalActivity = null;
      if (panel && source === S && generation === stateGeneration && (view === 'ranch' || view === 'kitchen' && settled)) render();
    } });
    activeAnimalActivity = modal;
  }

  function renderRanch() {
    const hs = state(), allAnimals = hs.animals, housing = rules.getAnimalHousing(S), capacity = housing.capacity;
    const animals = allAnimals.filter(a => (!ranchContext.animalId || a.id === ranchContext.animalId) && (!ranchContext.housingKey || housing.assignments[a.id] === ranchContext.housingKey));
    const timeUpdates = [], plan = animalCarePlan(S, animals);
    const feedNeeded = animals.reduce((sum, animal) => sum + Math.max(0, 4 - animal.feed), 0), readyTotal = allAnimals.reduce((n, a) => n + a.ready + a.readyPrime, 0);
    const todayCare = allAnimals.filter(a => a.petDay === rules.homesteadDay(Date.now())).length;
    const targeted = !!(ranchContext.animalId || ranchContext.housingKey), feedAction = { type: 'feed', ...(targeted ? { animalIds: animals.map(a => a.id) } : {}) };
    const nextStep = getHomesteadNextStep(S);
    const readyPrime = allAnimals.reduce((sum, animal) => sum + animal.readyPrime, 0);
    const top = h('div', { class: 'hs-ranch-summary' },
      h('div', { class: 'hs-ranch-overview' },
        h('strong', {}, `${housing.totalHoused} / ${capacity} 位已安置 · 待安置 ${housing.unhousedIds.length} 只`),
        h('div', { class: 'hs-bento-pills' },
          h('span', { class: 'hs-badge hs-badge--accent' }, `照料 ${todayCare}/${allAnimals.length}`),
          h('span', { class: 'hs-badge hs-badge--gold' }, `饲料 ${plan.food}`),
          h('span', { class: `hs-badge ${readyTotal > 0 ? 'hs-badge--ready' : ''}` }, `待收 ${readyTotal} 份${readyPrime ? ' · 优选 ' + readyPrime : ''}`))),
      h('div', { class: 'hs-actions' },
        button('全场收获', () => act({ type: 'collect' }), '', { disabled: !readyTotal }),
        roundButton(plan),
        button(`补满 · 可添${Math.min(feedNeeded, plan.food)}份`, () => act(feedAction), '', { disabled: !feedNeeded || !plan.food }),
        button('免费应急草料', () => act({ ...feedAction, emergency: true }), 'subtle', { disabled: !animals.some(a => a.feed + a.emergency < 4) })));
    const next = h('div', { class: 'hs-next-step', 'data-homestead-step': nextStep.id }, h('div', {}, h('strong', {}, nextStep.tag), small(nextStep.text)), button(nextStep.id === 'housing' ? '去摆放住处' : nextStep.label, () => api.openNextStep(), 'primary'));
    const grid = h('div', { class: 'hs-animal-grid' });
    for (const animal of animals) {
      const def = rules.ANIMAL[animal.kind], ready = Number(animal.ready || 0) + Number(animal.readyPrime || 0);
      const caredToday = animal.petDay === rules.homesteadDay(Date.now()), housed = !!housing.assignments[animal.id];
      const careBadge = !housed ? '待安置' : ready ? `可收 ${ready} 份` : caredToday ? '今日已伴' : '待陪伴';
      const name = h('input', { value: animalNameDrafts.get(animal.id) ?? animal.name, maxlength: 12, 'aria-label': `${animal.name}的名字`, class: 'hs-animal-name', oninput: () => animalNameDrafts.set(animal.id, name.value), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); animalNameDrafts.delete(animal.id); act({ type: 'rename', animalId: animal.id, name: name.value }); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); animalNameDrafts.delete(animal.id); name.value = animal.name; name.blur(); } } });
      const row = plan.rows.find(item => item.id === animal.id);
      const status = h('p', { class: 'hs-animal-status', 'data-animal-time': animal.id });
      const timeline = h('div', { class: 'hs-production', 'data-animal-production': row.action },
        status, h('span', { class: 'hs-ration' }, `待用饲料 ${row.waiting} · 应急草料 ${row.grass}`),
        h('p', { class: 'hs-muted' }, careHint(row)));
      const updateTime = () => {
        const current = state().animals.find(a => a.id === animal.id);
        if (!current) return;
        const parts = [];
        if (ready) parts.push(`${ready} 份${itemName(def.product)}可收取`);
        if (!row.housed) parts.push('等待安置');
        else if (current.cycleAt) {
          const left = Math.max(0, current.cycleAt - Math.max(Date.now(), state().lastNow || 0));
          const quality = current.cyclePrime ? '优选' : current.cycleEmergency ? '草料' : '普通';
          const percent = 100 - 100 * left / (def.cycleMs * (current.cycleEmergency ? 2 : 1));
          timeline.style.setProperty('--hs-production', `${Math.min(100, Math.max(0, percent))}%`);
          parts.push(`${quality} · ${timeLeft(left)}后${ready ? '再产一份' : '产出' + itemName(def.product)}`);
        } else if (ready >= 4) parts.push('满仓暂停');
        else parts.push(`添料后 ${timeLeft(def.cycleMs)} 产出${itemName(def.product)}`);
        status.textContent = parts.join(' · ');
      };
      updateTime(); timeUpdates.push(updateTime);
      const route = animalRouteUI(animal.id); timeUpdates.push(route.update);
      grid.append(h('article', { class: `hs-animal-card ${ready ? 'is-ready' : ''} ${caredToday ? 'is-cared' : ''} ${!housed ? 'is-unhoused' : ''}`.trim(), 'data-animal': animal.id, 'data-care-badge': careBadge }, h('div', { class: 'hs-animal-top' }, h('img', { src: animalIcon(animal.kind, animal.look), alt: def.name, title: def.desc }), h('div', {}, h('span', { class: 'hs-badge' }, def.name), h('div', { class: 'hs-name-row' }, name, button('改名', () => { animalNameDrafts.delete(animal.id); act({ type: 'rename', animalId: animal.id, name: name.value }); }, 'subtle')), small(`${({ shy: '有点害羞', friendly: '喜欢亲近', lively: '活泼好动' })[animal.personality] || '喜欢陪伴'} · 亲密 ${animal.love} / 100`))),
        h('div', { class: 'hs-love', title: `亲密 ${animal.love}/100` }, h('span', { style: { width: `${animal.love}%` } })),
        timeline,
        route.notice,
        h('div', { class: 'hs-actions hs-animal-main-actions' }, button(ready ? `亲手收获 ${ready} 份` : '尚未产出', () => openAnimalActivity(animal.id, 'collect'), row.action === 'collect' ? 'primary' : '', { disabled: !ready }), button(animal.petDay === rules.homesteadDay(Date.now()) ? '再陪它玩' : '陪伴梳毛', () => openAnimalActivity(animal.id, 'pet'), row.action === 'pet' ? 'primary' : ''), button('亲手喂食', () => openAnimalActivity(animal.id, 'feed'), row.action === 'feed' ? 'primary' : '', { disabled: !available('feed') || animal.feed >= 4 }), button('更多照料', () => openAnimalActions(animal.id), 'subtle')),
        h('div', { class: 'hs-actions' }, button(animal.grazing ? '回窝休息' : '到草地玩', () => act({ type: 'graze', animalId: animal.id, value: !animal.grazing }), 'subtle'), route.control,
          button(animal.love >= 20 ? '呼唤名字' : '亲密20 · 呼唤', () => { panel?.close(true); game.homesteadWorld?.callAnimal?.(animal.id); }, 'subtle', { disabled: animal.love < 20 }),
          button(animal.love >= 80 ? '一起合影' : '亲密80 · 合影', () => { panel?.close(true); game.homesteadWorld?.photoAnimal?.(animal.id); }, 'subtle', { disabled: animal.love < 80 }))));
    }
    if (!animals.length) grid.append(h('div', { class: 'hs-empty' }, panelArt('empty-coop'), small('这个住处暂时没有伙伴。可以查看全部伙伴，或领养一位新朋友。'), button('查看全部伙伴', () => { ranchContext = {}; render(); })));
    const care = h('aside', { class: 'hs-care-card' }, supplies(plan),
      h('div', { class: 'hs-actions' },
        button('到家园看看', () => { panel?.close(true); game.homesteadWorld?.visitRanch?.(); }, 'subtle'),
        button('装修 · 增添住处与摆件', goBuild, 'subtle')),
      small('后院装修的「牧场」分类有鸡舍、畜棚、兔窝和野餐桌。安置后就能邀请伙伴一起散步。'));
    const catalog = h('section', { class: 'hs-care-card hs-ranch-catalog' },
      adoptionOptions(housing),
      h('details', { class: 'hs-disclosure bento-row-card' }, h('summary', {}, '绒毛小工艺'), small('普通与优选绒毛都可使用，优先消耗普通材料。'), ...Object.values(rules.WOOL_TRADES).map(trade => {
        const cost = trade.cost || [['wool', trade.wool]], enough = cost.every(([id, n]) => usable(id) >= n), owned = trade.kind === 'owned' && S.owned?.includes(trade.item || trade.id), unlocked = hs.teaCount > 0;
        return h('div', { class: 'hs-adopt-option bento-row-card' }, button(trade.name, () => act({ type: 'woolTrade', trade: trade.id }), '', { disabled: !enough || owned || !unlocked }), small(owned ? '已经拥有这件小物' : cost.map(([id, n]) => `${itemName(id)} ${usable(id)}/${n}`).join(' · ')), !unlocked ? h('div', {}, small('完成一次招待后开放绒毛工艺。'), button('去招待朋友', () => goView('tea'), 'subtle')) : !enough && small('照料对应的伙伴，收取绒毛后就能制作。'));
      })),
      small('抚摸的亲密奖励与居民回礼均于北京时间00:00刷新。未登录不扣亲密。'));
    const scroll = h('div', { class: 'hs-ranch hs-scroll' }, h('div', { class: 'hs-ranch-heroes' }, top, next), targeted && h('div', { class: 'hs-focus-context' }, small(ranchContext.animalId ? '正在照顾这位伙伴' : '正在查看这个住处的伙伴'), button('查看全部伙伴', () => { ranchContext = {}; render(); }, 'subtle')), h('div', { class: 'hs-ranch-content' }, grid, care), catalog, renderRanchJournal(plan), h('div', { class: 'hs-actions' }, button('去厨房做菜', () => goView('kitchen')), button('去招待朋友', () => goView('tea')))); body.append(scroll);
    const productionStamp = () => JSON.stringify(state().animals.map(a => [a.id, a.ready, a.readyPrime, a.cycleAt, a.housingKey]));
    let animalStamp = productionStamp(), careDay = rules.homesteadDay(Date.now());
    const timer = setInterval(() => {
      if (document.hidden || !panel) return;
      rules.advanceHomestead(S, Date.now());
      const nextStamp = productionStamp();
      if (nextStamp !== animalStamp) { animalStamp = nextStamp; saveChanged({}, true); render(); }
      else if (careDay !== rules.homesteadDay(Date.now())) { careDay = rules.homesteadDay(Date.now()); render(); }
      else timeUpdates.forEach(update => update());
    }, 1500);
    viewCleanup = () => { clearInterval(timer); };
  }

  function openAnimalActions(id, opts = {}) {
    if (!state().animals.some(a => a.id === id)) { notify('这位伙伴已经离开，看看其他伙伴吧'); return; }
    let watchTimer = null, stamp = '', refreshRoute = () => {}, careDay = rules.homesteadDay(Date.now());
    const content = h('div', { class: 'hs-animal-menu' });
    const actionBack = ui._pendingModalBack; if (actionBack) ui._pendingModalBack = null;
    const modal = secondary(content, { onBack: actionBack?.onBack, backLabel: actionBack?.backLabel, onClose: () => { clearInterval(watchTimer); } });
    const currentStamp = () => { const a = state().animals.find(v => v.id === id); return JSON.stringify([a?.ready, a?.readyPrime, a?.cycleAt, a?.feed, a?.emergency, a?.love, a?.petDay, a?.housingKey, available('feed')]); };
    function draw() {
      const animal = state().animals.find(a => a.id === id);
      if (!animal) { modal.close(true); return; }
      const prevScroll = content.scrollTop || 0;
      const prevOpen = content.querySelector?.('details.hs-disclosure')?.open || false;
      const prevBtnIdx = content.contains?.(document.activeElement) ? [...content.querySelectorAll('button:not(:disabled)')].indexOf(document.activeElement) : -1;
      stamp = currentStamp();
      const def = rules.ANIMAL[animal.kind], ready = animal.ready + animal.readyPrime, home = rules.getAnimalHousing(S).assignments[id];
      const route = animalRouteUI(id, modal); refreshRoute = route.update;
      const action = data => { const result = act(data); if (result.ok) draw(); };
      const play = mode => { modal.close(true); game.ui.withBack(() => { if (actionBack) ui._pendingModalBack = actionBack; openAnimalActions(id, { focusSelector: `[data-animal-play="${mode}"]` }); }, '更多照料', () => openAnimalActivity(id, mode)); };
      const pet = button(animal.petDay === rules.homesteadDay(Date.now()) ? '再陪它玩' : '陪伴梳毛', () => play('pet'), '', { 'data-animal-play': 'pet' });
      const house = !home && Object.values(rules.HOUSING).find(v => v.kinds.includes(animal.kind));
      content.replaceChildren(h('div', { class: 'hs-animal-menu-heading bento-stat-bar' }, h('img', { src: animalIcon(animal.kind, animal.look), alt: def.name }), h('div', {}, h('h3', {}, animal.name), small(`${def.name} · 亲密 ${animal.love}/100`))),
        small(!home ? '等待安置：先在家园摆放适合它的住处。' : ready ? `${ready}份${itemName(def.product)}可以收取。` : animal.cycleAt ? `下一份产物约${timeLeft(animal.cycleAt - Date.now())}后完成。` : '料槽空了，添料后继续生产。'),
        house && h('div', { class: 'hs-actions' }, button(`去摆放${house.name}`, () => { modal.close(true); goBuild(house.id, 'home'); }, 'primary', { 'data-animal-house': '' })),
        small(`待用饲料 ${animal.feed} · 草料 ${animal.emergency} · 背包饲料 ${available('feed')}`),
        life.stamps(id),
        route.notice,
        h('div', { class: 'hs-actions' }, button(ready ? `亲手收获 ${ready} 份` : '尚未产出', () => play('collect'), ready ? 'primary' : '', { disabled: !ready, 'data-animal-play': 'collect' }), button('亲手喂食', () => play('feed'), '', { disabled: !available('feed') || animal.feed >= 4, 'data-animal-play': 'feed' }), pet, button('陪它坐会儿', () => life.openSit(id, draw), 'subtle', { 'data-animal-play': 'sit' })),
        h('div', { class: 'hs-actions' }, button('免费应急草料', () => action({ type: 'feed', animalId: id, emergency: true }), 'subtle', { disabled: animal.feed + animal.emergency >= 4 }), button(animal.grazing ? '回窝休息' : '到草地玩', () => action({ type: 'graze', animalId: id, value: !animal.grazing }), 'subtle')),
        h('div', { class: 'hs-actions' }, home && route.control, button('查看详细照料', () => { modal.close(true); ranchContext = { animalId: id }; if (!panel) game.ui.withBack(() => { if (actionBack) ui._pendingModalBack = actionBack; openAnimalActions(id, { focusSelector: '[data-animal-ranch]' }); }, '更多照料', () => show('ranch')); else show('ranch'); }, '', { 'data-animal-ranch': '' }), home && button('到它身边', () => { modal.close(true); panel?.close(true); game.homesteadWorld?.visitAnimal?.(id); })),
        home && small('安置好就能散步，不需要亲密等级。用平时的方式移动，走远了等一等它；先在自己的住处旁停留，也能看到它的回应。结束后会自己找路回窝。'),
        h('details', { class: 'hs-disclosure bento-row-card', open: prevOpen }, h('summary', {}, '安置与送养'), small('送养会让伙伴永久离开。至少保留一位伙伴，送养不退还领养费用。'), button('查看送养说明', () => showRehome(id, modal), 'subtle', { disabled: state().animals.length <= 1 }), state().animals.length <= 1 && small('这是目前唯一的伙伴，暂时不能送养。')));
      if (prevScroll) content.scrollTop = prevScroll;
      if (prevBtnIdx >= 0) {
        const btns = [...content.querySelectorAll('button:not(:disabled)')];
        btns[Math.min(prevBtnIdx, btns.length - 1)]?.focus({ preventScroll: true });
      }
    }
    draw();
    if (opts.focusSelector) content.querySelector(opts.focusSelector)?.focus({ preventScroll: true });
    watchTimer = setInterval(() => { if (document.hidden || !modal.isCurrent()) return; rules.advanceHomestead(S, Date.now()); if (currentStamp() !== stamp) { saveChanged({}, true); draw(); } else if (careDay !== rules.homesteadDay(Date.now())) { careDay = rules.homesteadDay(Date.now()); draw(); } else refreshRoute(); }, 1000);
  }
  // 换档时先丢弃旧界面的未写进度，避免两个存档恰巧使用相同任务编号而串写。
  const onReplace = () => {
    stateGeneration++;
    animalNameDrafts.clear();
    ranchContext = {}; kitchenContext = {}; tableContext = {};
    resetView(false);
    for (const current of [...secondaryPanels]) current.close(true);
    if (panel) render();
  };
  const off = bus.on('stateReplaced', onReplace);
  // 建造工作台：数据层在 world/yard-building.js，入口在建造岛的工坊
  const buildWorkbench = () => buildWorkbenchPanel(game, ui);
  const offBuild = bus.on('buildWorkbench', () => buildWorkbench());
  const api = {
    openNextStep() {
      if (destroyed) return;
      rules.advanceHomestead(S, Date.now());
      const next = getHomesteadNextStep(S);
      // 点击时重新派生，避免打开任务清单后收获、消耗或换天造成旧建议。
      if (next.action === 'build') { goBuild(next.furnitureId, next.zone); return; }
      if (next.action === 'shop') { const fromView = view, hadPanel = !!panel, savedBack = panelBack; panel?.close(true); if (hadPanel) game.ui.withBack(() => { panelBack = savedBack; show(fromView); }, '牧场与厨房', () => game.openShop(next.shopId || 'cafe')); else game.openShop(next.shopId || 'cafe'); return; }
      if (next.action === 'prep') { show('prep'); return; }
      if (['pet', 'feed', 'collect'].includes(next.action)) { openAnimalActivity(next.animalId, next.action); return; }
      if (next.action === 'table') { api.openTable({ surface: next.surface, zone: next.zone }); return; }
      if (next.action === 'kitchen') { api.openKitchen({ recipeId: next.recipeId }); return; }
      if (next.action === 'ranch') ranchContext = next.animalId ? { animalId: next.animalId } : {};
      if (next.action === 'tea') kitchenContext = {};
      show(next.action);
    },
    getPreviewStats() { return preview?.stats ? { ...preview.stats } : null; },
    openKitchen(context = {}) {
      kitchenContext = context || {};
      const target = rules.RECIPE[context?.recipeId] ? context.recipeId : state().prep?.recipe;
      if (target) {
        selectedRecipe = target; query = ''; filter = 'all'; count = 1;
        const requested = context?.variant ?? (state().prep?.recipe === target ? state().prep.variant : 'plain');
        variant = rules.RECIPE[target].milkOption && requested === 'milky' ? 'milky' : 'plain';
      }
      show('kitchen');
    },
    openRanch(context = {}) { ranchContext = context || {}; show('ranch'); }, openAnimalActions, openAnimalActivity,
    openPantry() { show('pantry'); }, openTea(context = {}) { kitchenContext = context || {}; show('tea'); },
    openBuildWorkbench: () => buildWorkbench(), openTable(context = {}) { tableContext = context || {}; kitchenContext = context || {}; show('table'); },
    applyTableAction(action) {
      if (destroyed || !['place', 'placePair', 'retrieve', 'eatPlaced'].includes(action?.type)) return { ok: false, message: '请重新打开桌面' };
      return act(action, { silent: true, redraw: false });
    },
    openDishActions,
    dispose() { destroyed = true; walkHUD.dispose(); for (const current of [...secondaryPanels]) current.close(true); panel?.close(true); resetView(); if (typeof off === 'function') off(); if (typeof offBuild === 'function') offBuild(); },
  };
  return api;
}

