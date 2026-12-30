// 游乐园建造工作台蓝图配置、商业街/布局脚手架与拆景同步辅助：统一调用 shared 层纯规则与客人引用同步，避免 DOM 层手改数组下标。
import { S, save } from '../../core/state.js';
import { audio } from '../../core/audio.js';
import { h } from '../../core/util.js';
import { ui } from '../../ui/ui.js';
import {
  rideOf, removeScenery, syncShopRemoved, placePath, applyParkLayoutPreset,
  CORE_SHELL_COST, CORE_SHELL_THEMES, CORE_SHELL_SOCKETS, CORE_SHELL_LABELS,
  isShellEligible, setSceneryShell, BUILT_IN_BLUEPRINTS, exportBlueprint, applyBlueprint,
  planParkBlueprint, blueprintCost,
} from '../../shared/seaside-park.js';
import { sceneryOf, ridePathConnected, rideBody, connectedPathTiles } from '../../shared/park-scenery.js';
import { buildParkStreet } from '../../shared/park-opening.js';

export const PARK_BUILD_BLUEPRINTS = Object.freeze({
  tabs: Object.freeze([
    ['scenery', '🧱 景物摊位'],
    ['rides', '🎠 设施选址'],
    ['path', '🛤️ 步道网格'],
    ['track', '🎢 轨道特技'],
  ]),
  gridSteps: Object.freeze([
    { step: 0.5, label: '📐 网格 0.5m' },
    { step: 1, label: '📐 网格 1m' },
    { step: 0, label: '📐 网格 关' },
  ]),
});

// 拆除已摆设施/小卖部/厕所后，经 shared 层按 UID 与存档同步清理客人队列和摊位统计，不手移下标。
export function removeSceneryWithSync(view, index, removedEntry = null) {
  const entry = removedEntry || S.park.scenery?.[index] || null;
  const res = removeScenery(S, index);
  if (res.ok) syncShopRemoved(view?.life?.crowd, S.park, entry, index);
  return res;
}

export function autoConnectSceneryPath(view, { ride, sel = -1, pathTool = '' } = {}) {
  let tx = 0, tz = 14, label = rideOf(ride)?.name || '设施';
  if (sel >= 0 && S.park.scenery?.[sel]) {
    const entry = S.park.scenery[sel], def = sceneryOf(entry[0]);
    tx = entry[1]; tz = entry[2];
    label = def?.name || label;
    let gx = 0, gz = 14, bestD = Infinity;
    for (const [px, pz] of connectedPathTiles(S.park)) {
      const d = Math.hypot(tx - px, tz - pz);
      if (d < bestD) { bestD = d; gx = px; gz = pz; }
    }
    const dx = gx - tx, dz = gz - tz, dist = Math.hypot(dx, dz) || 1;
    const off = Math.ceil((def?.r || 1.2) + 0.6);
    tx = Math.round(tx + (dx / dist) * off);
    tz = Math.round(tz + (dz / dist) * off);
  } else {
    const body = rideBody(ride, view.samples, S.park);
    [tx, tz] = body.queue || [0, 14];
  }
  const style = pathTool && pathTool !== 'erase' ? pathTool : 'path_brick';
  const pts = ridePathConnected.autoConnectPoints ? ridePathConnected.autoConnectPoints(S.park, tx, tz) : [];
  let added = 0;
  for (const [px, pz, dir = 0] of pts) {
    if (placePath(S, px, pz, style, dir).ok) added++;
  }
  save(); audio.sfx('place');
  return { added, label };
}

export function applyStarterStreetBlueprint(view) {
  const res = buildParkStreet(S, view.samples);
  if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-street' }); return res; }
  save(); audio.sfx('fanfare');
  ui.toast(`建成 ${res.placed} 座设施，铺设 ${res.pathsAdded} 格步道 · 花费 ${res.cost}`, { kind: 'live-reward' });
  return res;
}

export function applyLayoutPresetBlueprint(view, presetId) {
  if (!presetId) return { ok: false };
  const res = applyParkLayoutPreset(S, presetId);
  if (!res.ok) return res;
  save(); audio.sfx('fanfare'); view.rebuildScenery();
  ui.toast(`已应用全园大师布局：「${res.name}」`, { kind: 'live-reward' });
  return res;
}

// 寻找距离锚点最近且不冲突的蓝图落点（优先锚点，其次主轴左右空位及螺旋格点）。
function findBlueprintAnchor(rawBp, rot, preferred) {
  const candidates = [];
  if (preferred && Number.isFinite(preferred.x) && Number.isFinite(preferred.z)) {
    const px = Math.round(preferred.x), pz = Math.round(preferred.z);
    if (Math.hypot(px, pz + 2) >= 6.8) candidates.push([px, pz]);
  }
  candidates.push([6, 12], [-6, 12], [8, 12], [-8, 12], [6, 16], [-6, 16], [10, 8], [-10, 8]);
  for (let r = 4; r <= 26; r += 2) {
    for (const [dx, dz] of [[r, 10], [-r, 10], [r, 14], [-r, 14], [0, 10 + r], [r, 4], [-r, 4]]) {
      candidates.push([dx, dz]);
    }
  }
  for (const [ax, az] of candidates) {
    const plan = planParkBlueprint(S.park, rawBp, ax, az, { rot });
    if (plan.ok) return { x: ax, z: az, plan };
  }
  const fb = candidates[0] || [6, 12];
  return { x: fb[0], z: fb[1], plan: planParkBlueprint(S.park, rawBp, fb[0], fb[1], { rot }) };
}

// Core & Shell 拼搭外壳与 4 插槽检视挂载器（零循环依赖，仅依赖 shared 与 UI 工具层）。
export function renderShellInspector(host, index, { onUpdated } = {}) {
  if (!host) return;
  const entry = S.park.scenery?.[index];
  if (!entry || !isShellEligible(entry[0])) {
    host.replaceChildren();
    return;
  }
  const cfg = entry[4] && typeof entry[4] === 'object' ? entry[4] : {};
  const curSh = cfg.sh || '';
  const curSk = cfg.sk && typeof cfg.sk === 'object' ? cfg.sk : {};
  const hasShell = Boolean(curSh || Object.keys(curSk).length);
  const hasWall = curSk.w === 1;

  const applyShell = (nextCfg, msg) => {
    const res = setSceneryShell(S, index, nextCfg);
    if (!res.ok) {
      ui.toast(res.message || '外壳配置未能应用', { dedupeKey: 'park-shell' });
      audio.sfx('error');
      return;
    }
    save();
    audio.sfx('equip');
    ui.toast(msg, { dedupeKey: 'park-shell' });
    onUpdated?.(res);
  };

  const buildNextCfg = (patchSk) => {
    const nextSk = { ...curSk, ...patchSk };
    for (const k of ['r', 's', 't']) if (!nextSk[k]) delete nextSk[k];
    if (nextSk.w !== 1) delete nextSk.w;
    const out = {};
    if (curSh) out.sh = curSh;
    if (Object.keys(nextSk).length) out.sk = nextSk;
    return Object.keys(out).length ? out : null;
  };

  const socketSelect = (key, label, keys) => h('label', { class: 'park-shell-slot' }, label,
    h('select', {
      'data-shell-socket': key,
      'aria-label': label,
      onchange: (e) => applyShell(buildNextCfg({ [key]: e.target.value || undefined }), `已更新${label}`),
    },
      h('option', { value: '' }, `默认${label}`),
      ...keys.map((k) => h('option', { value: k, selected: curSk[key] === k ? '' : null }, CORE_SHELL_LABELS[key]?.[k] || k))));

  const themeChips = CORE_SHELL_THEMES.map((t) => h('button', {
    type: 'button',
    class: 'park-shell-chip bento-tile' + (curSh === t.id ? ' on' : ''),
    'data-shell-theme': t.id,
    'aria-pressed': String(curSh === t.id),
    onclick: () => applyShell(
      { sh: t.id, ...(Object.keys(curSk).length ? { sk: { ...curSk } } : {}) },
      `已换装「${t.name}」外壳`,
    ),
  }, h('b', {}, t.name), h('small', {}, `遮挡 -${Math.round(t.shield * 100)}% 辐射`)));

  host.replaceChildren(
    h('div', { class: 'park-blueprint-box' },
      h('div', { class: 'park-insp-head' },
        h('b', {}, '🏠 Core & Shell 拼搭外壳'),
        h('small', {}, hasShell ? '已加壳 · 换装免费' : `首次加装 ${CORE_SHELL_COST} 噗灵`)),
      h('div', { class: 'park-shell-grid' }, ...themeChips),
      h('div', { class: 'park-blueprint-io' },
        socketSelect('r', '顶冠', CORE_SHELL_SOCKETS.roof),
        socketSelect('s', '招牌', CORE_SHELL_SOCKETS.sign),
        socketSelect('t', '花饰', CORE_SHELL_SOCKETS.trim),
        h('button', {
          type: 'button',
          class: 'btn alt sm bento-tile' + (hasWall ? ' on' : ''),
          'data-shell-wall': '1',
          'aria-pressed': String(hasWall),
          onclick: () => applyShell(
            buildNextCfg({ w: hasWall ? 0 : 1 }),
            hasWall ? '已切换为敞开亭柱' : '已加装防雨半墙（增强遮挡）',
          ),
        }, hasWall ? `🧱 ${CORE_SHELL_LABELS.w[1]}` : `🏛️ ${CORE_SHELL_LABELS.w[0]}`),
        h('button', {
          type: 'button',
          class: 'btn alt sm bento-tile',
          'data-shell-clear': '1',
          disabled: hasShell ? null : '',
          onclick: () => applyShell(null, '已拆除定制外壳与挂件'),
        }, '拆壳/无壳'))));
}

// 区域蓝图库（预置组合、90°旋转、导出与 JSON 套用）挂载器。
export function renderBlueprintSection(host, { getAnchor, onApplied } = {}) {
  if (!host) return;
  let rot = 0;
  let curAnchor = [6, 12];
  const jsonEl = h('textarea', {
    rows: 2,
    'data-bp-json': '1',
    'aria-label': '区域蓝图 JSON 数据',
    placeholder: '点上方预置蓝图或「导出周边 8m」，也可粘贴蓝图 JSON 后套用…',
  });
  const metaEl = h('p', { class: 'park-tip', 'data-bp-meta': '1' });
  const rotBtn = h('button', {
    type: 'button',
    class: 'btn alt sm bento-tile',
    'data-bp-rot': '1',
    onclick: () => {
      rot = (rot + 1) % 4;
      rotBtn.textContent = `🔄 旋转 ${rot * 90}°`;
      syncPreview();
      audio.sfx('tap');
    },
  }, '🔄 旋转 0°');

  const parseJson = () => {
    const raw = jsonEl.value.trim();
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return undefined; }
  };

  const syncPreview = () => {
    const parsed = parseJson();
    if (parsed === null) {
      metaEl.textContent = '选择预置拼搭组，或把当前锚点周边 8m 导成蓝图复用';
      return;
    }
    if (parsed === undefined) {
      metaEl.textContent = '⚠️ 蓝图 JSON 语法有误，请检查括号或引号';
      return;
    }
    const found = findBlueprintAnchor(parsed, rot, getAnchor?.());
    curAnchor = [found.x, found.z];
    const cost = found.plan?.ok ? found.plan.cost : blueprintCost(parsed);
    metaEl.textContent = found.plan?.ok
      ? `📍 自动落点 [${found.x}, ${found.z}] · 预计花费 ${cost} 噗灵（含 ${found.plan.items.length} 景物 / ${found.plan.paths.length} 步道）`
      : `📍 锚点 [${found.x}, ${found.z}] · 暂不可落位：${found.plan?.reason || '请换位置或旋转'}（预估 ${cost} 噗灵）`;
  };

  jsonEl.addEventListener('input', syncPreview);

  const presetBtns = BUILT_IN_BLUEPRINTS.map((bp) => h('button', {
    type: 'button',
    class: 'btn alt sm bento-tile',
    'data-bp-preset': bp.id,
    title: bp.desc,
    onclick: () => {
      jsonEl.value = JSON.stringify(bp, null, 2);
      syncPreview();
      audio.sfx('tap');
    },
  }, `📐 ${bp.name}`));

  const exportBtn = h('button', {
    type: 'button',
    class: 'btn alt sm bento-tile',
    'data-bp-export': '1',
    onclick: () => {
      const pref = getAnchor?.();
      const ax = Number.isFinite(pref?.x) ? Math.round(pref.x) : curAnchor[0];
      const az = Number.isFinite(pref?.z) ? Math.round(pref.z) : curAnchor[1];
      const bp = exportBlueprint(S, ax, az, 8);
      jsonEl.value = JSON.stringify(bp, null, 2);
      syncPreview();
      audio.sfx('pop');
      ui.toast(`已导出 (${ax}, ${az}) 周边 8m 蓝图（${bp.items.length} 景物 / ${bp.paths.length} 步道）`, { dedupeKey: 'park-bp' });
    },
  }, '📤 导出周边 8m');

  const applyBtn = h('button', {
    type: 'button',
    class: 'btn sm bento-tile',
    'data-bp-apply': '1',
    onclick: () => {
      const parsed = parseJson();
      if (!parsed) {
        ui.toast(parsed === undefined ? '蓝图 JSON 格式无效' : '请先选择预置蓝图或填入蓝图 JSON', { dedupeKey: 'park-bp' });
        audio.sfx('error');
        return;
      }
      const found = findBlueprintAnchor(parsed, rot, getAnchor?.());
      const res = applyBlueprint(S, parsed, found.x, found.z, { rot });
      if (!res.ok) {
        ui.toast(res.message || '蓝图落位失败', { dedupeKey: 'park-bp' });
        audio.sfx('error');
        return;
      }
      save();
      audio.sfx('fanfare');
      ui.toast(`已于 (${found.x}, ${found.z}) 套用「${res.blueprint.name}」（-${res.cost} 噗灵）`, { kind: 'live-reward', dedupeKey: 'park-bp' });
      syncPreview();
      onApplied?.(res);
    },
  }, '✨ 一键套用');

  if (BUILT_IN_BLUEPRINTS[0]) jsonEl.value = JSON.stringify(BUILT_IN_BLUEPRINTS[0], null, 2);
  syncPreview();

  host.replaceChildren(
    h('div', { class: 'park-blueprint-box' },
      h('div', { class: 'park-insp-head' }, h('b', {}, '📐 区域蓝图拼搭与分享')),
      h('div', { class: 'park-blueprint-io' }, ...presetBtns, rotBtn),
      metaEl,
      jsonEl,
      h('div', { class: 'park-blueprint-io' }, exportBtn, applyBtn)));
}
