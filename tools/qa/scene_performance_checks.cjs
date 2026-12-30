// 渲染筛选确定性回归：真实 Three 对象/批次，内存场景；不启动 GPU、服务或玩家存档。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict'), crypto = require('crypto');
if (!vm.SourceTextModule) {
  const child = require('child_process').spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', __filename, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(child.status ?? 1);
}
const root = path.resolve(__dirname, '../..'), THREE = require('three');
const baseline = process.env.SCENE_BASELINE || process.argv[2];
const sourcePath = 'js/world/scene-performance.js', sceneryPath = 'js/world/town/scenery.js';
const before = baseline ? path.resolve(baseline) : null;
const clone = value => JSON.parse(JSON.stringify(value));
const checks = [];
const totals = () => ({ arrays: 0, filterCalls: 0, someCalls: 0, someVisits: 0, sliceCalls: 0, sets: 0, eligible: 0, near: 0, builds: 0 });
function trackedTypes(counts) {
  class TrackedArray extends Array {
    constructor(...args) { super(...args); counts.arrays++; }
    filter(fn, arg) { counts.filterCalls++; return super.filter(fn, arg); }
    some(fn, arg) { counts.someCalls++; return super.some((...a) => { counts.someVisits++; return fn.apply(arg, a); }); }
    slice(...args) { counts.sliceCalls++; return super.slice(...args); }
  }
  class TrackedSet extends Set { constructor(...args) { super(...args); counts.sets++; } }
  return { TrackedArray, TrackedSet };
}
async function optimizerType(old, counts) {
  const { TrackedSet } = trackedTypes(counts), context = vm.createContext({ console, Set: TrackedSet });
  const { mergeStatic } = (await loadIsland(false)).kit;
  const kit = new vm.SyntheticModule(['THREE', 'mergeStatic'], function () { this.setExport('THREE', THREE); this.setExport('mergeStatic', mergeStatic); }, { context });
  const file = path.join(old ? before : root, sourcePath);
  const mod = new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { context, identifier: file });
  await mod.link(specifier => { assert.equal(specifier, '../core/kit.js'); return kit; }); await mod.evaluate();
  return mod.namespace.ScenePerformance;
}
async function fixture(old = false) {
  const counts = totals(), { TrackedArray } = trackedTypes(counts), Optimizer = await optimizerType(old, counts);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.children = new TrackedArray();
  const geometry = new THREE.BoxGeometry(1, 1, 1), material = new THREE.MeshStandardMaterial({ color: '#ff88aa' });
  const records = new Map(), decors = {};
  const mesh = (name, x, options = {}) => {
    const obj = new THREE.Mesh(geometry, options.transparent ? new THREE.MeshStandardMaterial({ transparent: true, opacity: .5 }) : material);
    obj.name = name; obj.position.set(x, 0, 0); scene.add(obj); return obj;
  };
  mesh('plain-near', -8); mesh('plain-far', 900);
  const light = new THREE.DirectionalLight(); light.name = 'light'; scene.add(light);
  function decor(name, x) {
    return decors[name] = { lot: { x0: x - 10, cols: 20 }, entries: new TrackedArray() };
  }
  function rec(decor, name, x, options = {}) {
    const obj = mesh(name, x, options), record = { e: { id: options.id || 'chair' }, obj, tick: options.tick ? () => {} : null };
    if (options.hidden) obj.visible = false;
    if (options.scale) obj.scale.setScalar(options.scale);
    if (options.seasonal) obj.userData.seasonalPlant = true;
    if (options.childHidden) { const child = new THREE.Mesh(geometry, material); child.visible = false; obj.add(child); }
    decor.entries.push(record); records.set(name, record); return record;
  }
  const near = decor('home', 0), far = decor('house', 500);
  rec(near, 'chair-a', 1); rec(near, 'chair-b', 3); rec(near, 'animated', 4, { tick: true });
  rec(near, 'plant', 5, { seasonal: true }); rec(near, 'plot', 6, { id: 'plot' });
  rec(near, 'hidden', 7, { hidden: true }); rec(near, 'popping', 8, { scale: .3 });
  rec(near, 'transparent', 9, { transparent: true }); rec(near, 'hidden-child', 10, { childHidden: true });
  rec(far, 'far-chair', 501);
  const town = { scene, camera, decors }, optimizer = new Optimizer(town);
  for (const [name, count] of [['eligible', 'eligible'], ['near', 'near'], ['buildDecor', 'builds']]) {
    const fn = optimizer[name]; optimizer[name] = function (...args) { counts[count]++; return fn.apply(this, args); };
  }
  return { counts, town, optimizer, records, rec, near, far, reset: () => Object.assign(counts, totals()) };
}
function selectedSnapshot(scene) {
  return Array.from(scene.children, obj => obj.isInstancedMesh ? { batch: true, count: obj.count,
    geometry: obj.geometry.type, material: obj.material.color.getHex(), matrices: Array.from(obj.instanceMatrix.array),
    castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, renderOrder: obj.renderOrder, layers: obj.layers.mask }
    : { root: obj.name, visible: obj.visible, scale: obj.scale.toArray() });
}
function capture(f) {
  const original = f.town.scene.children, parents = Array.from(original, obj => obj.parent);
  let selected;
  const result = f.optimizer.render(() => { selected = selectedSnapshot(f.town.scene); return 'draw-result'; });
  assert.equal(result, 'draw-result'); assert.equal(f.town.scene.children, original);
  original.forEach((obj, i) => assert.equal(obj.parent, parents[i]));
  return { selected, stats: clone(f.optimizer.stats), caches: Array.from(f.optimizer.decorCaches.values(), cache => ({
    sources: Array.from(cache.sources, rec => rec.obj.name), replaced: Array.from(cache.replaced, obj => obj.name), batches: cache.batches.length })) };
}
async function test(label, fn) {
  const detail = await fn(); checks.push({ label, pass: true, ...(detail === undefined ? {} : { detail }) }); console.log('PASS ' + label);
}
async function loadIsland(old, maps) {
  const context = vm.createContext({ console, Math, performance: { now: () => 0 } }), modules = new Map();
  if (maps) context.Map = class extends Map {
    constructor(...args) { super(...args); this.scans = 0; maps.push(this); }
    values() { this.scans++; return super.values(); }
  };
  function at(file) {
    if (modules.has(file)) return modules.get(file);
    let mod;
    if (file === 'three') mod = new vm.SyntheticModule(Object.keys(THREE), function () { for (const key of Object.keys(THREE)) this.setExport(key, THREE[key]); }, { context, identifier: file });
    else if (file === path.join(root, 'js/core/state.js')) mod = new vm.SyntheticModule(['bus'], function () { this.setExport('bus', { emit() {}, on() {} }); }, { context, identifier: file });
    else mod = new vm.SourceTextModule(fs.readFileSync(old && file === path.join(root, sceneryPath) ? path.join(before, sceneryPath) : file, 'utf8'), { context, identifier: file });
    modules.set(file, mod); return mod;
  }
  const mod = at(path.join(root, sceneryPath));
  await mod.link((specifier, from) => at(specifier === 'three' ? 'three' : specifier.startsWith('three/addons/')
    ? path.join(root, 'node_modules/three/examples/jsm', specifier.slice(13)) : path.resolve(path.dirname(from.identifier), specifier)));
  await mod.evaluate();
  const town = { scene: new THREE.Scene(), seasons: { registerGround: object => object } };
  mod.namespace.buildIsland(town);
  const water = town.scene.children.find(object => object.material?.uniforms === town.waterU);
  assert.ok(water, 'actual buildIsland water'); assert.equal(water.geometry.parameters.width, 900); assert.equal(water.geometry.parameters.height, 900);
  const occlusion = modules.get(path.join(root, 'js/world/town/occlusion.js'))?.namespace;
  const kit = modules.get(path.join(root, 'js/core/kit.js'))?.namespace;
  return { town, water, occlusion, kit };
}
async function resourceOwnership() {
  // 只在当前 VM 内观察真实工具箱的缓存，不把测试入口挂到游戏对象。
  const maps = [], { kit } = await loadIsland(false, maps);
  const entry = resource => {
    for (const cache of maps) for (const [key, item] of cache) if (item === resource) return [cache, key];
    assert.fail('应找到工具箱资源');
  };
  const first = new THREE.Texture(), next = new THREE.Texture(), own = new THREE.Texture();
  const geo = kit.rboxGeo(.28, .4, .31, .01), mat = kit.mat('#f87593', { map: first });
  const [geos, gk] = entry(geo), [mats, mk] = entry(mat);
  const gCopy = geo.clone(), mCopy = mat.clone(), gNew = geo.clone(), mNew = mat.clone();
  const last = new THREE.Texture(), scene = new THREE.Scene(), released = [];
  mCopy.bumpMap = own; mNew.map = last;
  for (const [name, item] of Object.entries({ geo, mat, first, next, own, gCopy, mCopy, gNew, mNew, last })) {
    item.addEventListener('dispose', () => released.push(name));
  }
  const release = (expected, why) => {
    released.length = 0;
    kit.disposeSceneResources(scene);
    assert.deepEqual(released.sort(), expected.sort(), why);
    scene.clear(); scene.background = scene.environment = null;
  };
  geos.scans = mats.scans = 0;
  scene.add(new THREE.Mesh(geo, mat));
  release([], '只移除共用零件不逐项扫描缓存');
  assert.equal(geos.scans + mats.scans, 0);
  scene.add(new THREE.Mesh(gCopy, mCopy), new THREE.Mesh(gCopy, mCopy));
  scene.environment = own;
  release(['gCopy', 'mCopy', 'own'], '独立克隆和独占贴图各释放一次，保留共享贴图');
  assert.equal(mats.scans, 1, '多处贴图引用只需扫描一次');
  mat.map = next; scene.background = first; scene.environment = next;
  release(['first'], '缓存材质换图后，仅旧贴图失去共享引用');
  geos.set(gk, gNew); mats.set('alias', mat); mats.set(mk, mNew);
  scene.add(new THREE.Mesh(geo, mat), new THREE.Mesh(gNew, mNew));
  release(['geo'], '替换缓存后，另有键仍指向的材质保留');
  mats.delete('alias'); scene.add(new THREE.Mesh(gNew, mat)); scene.background = next;
  release(['mat', 'next'], '最后一处共享引用失效后旧材质和贴图可释放');
  geos.clear(); mats.delete(mk); geos.set(gk, gNew); mats.set(mk, mNew);
  scene.add(new THREE.Mesh(gNew, mNew)); scene.environment = last;
  release([], '清空或移除后重新入缓存的对象仍受保护');
  geos.clear(); mats.delete(mk); scene.add(new THREE.Mesh(gNew, mNew)); scene.environment = last;
  release(['gNew', 'mNew', 'last'], '清空和失效后的几何、材质和贴图不再滞留');
}
async function cameraFixture() {
  const { occlusion, kit } = await loadIsland(false);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), player = { root: new THREE.Group() };
  const town = { scene, player, camera, pos: new THREE.Vector3(), zone: 'town', camMode: 'play' };
  const material = new THREE.MeshStandardMaterial({ color: 0xcd9e89 });
  const house = x => {
    const group = new THREE.Group();
    group.userData.staticScenery = true;
    group.position.set(x, 1.5, 5);
    group.add(new THREE.Mesh(new THREE.BoxGeometry(2, 3, 2), material));
    scene.add(group);
    return occlusion.registerCameraBlocker(town, group);
  };
  scene.add(player.root);
  camera.position.set(0, 2, 10);
  const near = house(0), neighbor = house(4);
  const marker = { position: new THREE.Vector3(0, 3, 5.5) };
  kit.mergeStaticChunks(scene, {
    keep: [player.root],
    onChunk: (mesh, sources) => occlusion.recordBlockerChunk(town, mesh, sources),
  });
  const chunk = scene.getObjectByName('static-chunk-merged');
  assert.ok(chunk && chunk.geometry.attributes.position.count === 72, '相邻房屋实际合为同批');
  scene.updateMatrixWorld(true);
  const base = chunk.material, original = chunk.geometry.groups;
  const step = (snap = false, reduced = false) => occlusion.updateCameraOcclusion(town, 1/60, snap, reduced);
  const stats = () => occlusion.cameraOcclusionStats(town);
  const restored = () => {
    assert.equal(near.visible && neighbor.visible, true);
    assert.equal(chunk.material, base);
    assert.equal(chunk.geometry.groups, original);
    assert.equal(chunk.geometry.drawRange.count, Infinity);
    assert.equal(stats().materials, 0);
    assert.equal(stats().masked, 0);
    assert.equal(occlusion.hidesDoorMarker(town, marker), false);
  };
  return { town, near, neighbor, base, occlusion, marker, chunk, step, stats, restored };
}
async function main() {
  await test('实际批次替换、根顺序、排除资格及当前区域保持', async () => {
    const current = await fixture(); const result = capture(current);
    assert.deepEqual(result.caches[0].replaced, ['chair-a', 'chair-b']);
    assert.equal(result.selected.filter(item => item.batch).length, 1);
    assert.equal(result.selected.at(-1).count, 2);
    assert.ok(result.selected.some(item => item.root === 'transparent'));
    assert.ok(!result.selected.some(item => item.root === 'plain-far'));
    if (before) assert.deepEqual(result, capture(await fixture(true)));
    return result.stats;
  });
  await test('稳定60帧：eligible逐条保留，消除筛选数组和Set分配/第二次sources扫描', async () => {
    async function run(old) {
      const f = await fixture(old); capture(f); f.reset();
      const refs = new Set();
      for (let i = 0; i < 60; i++) f.optimizer.render(() => refs.add(f.town.scene.children));
      const result = { ...f.counts, selectedArrays: refs.size };
      assert.equal(result.eligible, 60 * f.near.entries.length); assert.equal(result.near, 60 * f.town.scene.children.length); assert.equal(result.builds, 0);
      if (!old) { assert.equal(result.arrays, 0); assert.equal(result.filterCalls, 0); assert.equal(result.someVisits, 0); assert.equal(result.sets, 0); assert.equal(refs.size, 1); }
      return result;
    }
    const current = await run(false), old = before ? await run(true) : null;
    if (old) { assert.equal(old.arrays, 180); assert.equal(old.sets, 60); assert.equal(old.selectedArrays, 60); assert.equal(old.eligible, current.eligible); assert.equal(old.near, current.near); }
    return { frames: 60, current, before: old, counting: 'TrackedArray counts only filter/slice arrays; reusable selected/replaced identities also checked. This is not an elapsed-time benchmark.' };
  });
  await test('缩放/显隐/动画资格与新增删除重排在同revision立即更新', async () => {
    async function run(old) {
      const f = await fixture(old), results = [capture(f)];
      f.records.get('popping').obj.scale.setScalar(1); results.push(capture(f));
      f.records.get('hidden').obj.visible = true; results.push(capture(f));
      f.records.get('chair-a').obj.visible = false; results.push(capture(f));
      f.records.get('animated').tick = null; results.push(capture(f));
      f.records.get('plant').obj.userData.seasonalPlant = false; results.push(capture(f));
      f.near.entries.reverse(); results.push(capture(f));
      f.rec(f.near, 'new-chair', -1); results.push(capture(f));
      f.near.entries.splice(f.near.entries.indexOf(f.records.get('chair-b')), 1); results.push(capture(f));
      f.near.entries.length = 0; results.push(capture(f));
      assert.equal(results.at(-1).caches[0].sources.length, 0); assert.equal(results.at(-1).caches[0].batches, 0);
      return results;
    }
    const current = await run(false); if (before) assert.deepEqual(current, await run(true)); return { states: current.length };
  });
  await test('多零件家具按材质先并再按件实例化：外形不变，同款共用一份几何，换材质即更新，收走后释放', async () => {
    const f = await fixture(); f.near.entries.length = 0; f.town.scene.children.length = 0;
    const geometry = new THREE.BoxGeometry(.2, .2, .2), wood = new THREE.MeshStandardMaterial({ color: '#d2a67e' }), cloth = new THREE.MeshStandardMaterial({ color: '#ffd0de' });
    const chair = (name, x, turn) => {
      const record = f.rec(f.near, name, x), parts = record.obj = new THREE.Group();
      f.town.scene.children.pop(); parts.name = name; parts.position.set(x, .05, 1); parts.rotation.y = turn; f.town.scene.add(parts);
      for (let i = 0; i < 12; i++) { const part = new THREE.Mesh(geometry, i % 3 ? wood : cloth); part.position.set(i * .1, i * .2, -i * .05); part.rotation.z = i * .3; part.castShadow = true; parts.add(part); }
      return parts;
    };
    const chairs = [chair('fine-a', 1, 0), chair('fine-b', 3, Math.PI / 2)];
    // 顶点按世界坐标排好后逐个比较，证明合并没有挪动任何一个零件
    const corners = (list) => list.flatMap(o => {
      const out = [], v = new THREE.Vector3(), m = new THREE.Matrix4(), g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
        o.isInstancedMesh ? o.getMatrixAt(k, m) : m.copy(o.matrixWorld);
        for (let i = 0; i < g.attributes.position.count; i++) out.push(v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m).toArray().map(n => (Math.round(n * 1e3) + 0) / 1e3).join() + o.material.uuid);
      }
      return out;
    }).sort();
    const drawn = () => { let list; f.optimizer.render(() => { list = Array.from(f.town.scene.children).filter(o => o.isInstancedMesh); }); return list; };
    let batches = drawn();
    assert.equal(batches.length, 2, '24 个零件只剩两种材质各画一次'); assert.ok(batches.every(b => b.count === 2 && b.castShadow));
    assert.deepEqual(corners(batches), corners(chairs.flatMap(o => o.children)));
    const kept = batches.map(b => b.geometry); let released = 0;
    for (const g of kept) g.addEventListener('dispose', () => released++);
    geometry.addEventListener('dispose', () => assert.fail('共用零件不能释放'));
    f.optimizer.invalidateDecor(); batches = drawn();
    assert.deepEqual(batches.map(b => b.geometry.uuid), kept.map(g => g.uuid), '重建批次沿用已合并的几何');
    const dyed = new THREE.MeshStandardMaterial({ color: '#8fd0f5' });
    for (const part of chairs[1].children) if (part.material === cloth) part.material = dyed;
    f.optimizer.invalidateDecor(); batches = drawn();
    assert.ok(batches.some(b => b.material === dyed && b.count === 1)); assert.ok(batches.some(b => b.material === cloth && b.count === 1)); assert.equal(released, 0);
    f.near.entries.length = 0; assert.equal(drawn().length, 0); assert.equal(released, 2, '家具收走后合并几何释放');
    return { parts: 24, draws: 2 };
  });
  await test('显式失效重建释放旧批次，清空与dispose不释放共享几何材质', async () => {
    await resourceOwnership();
    const f = await fixture(); capture(f); let disposed = 0, sharedDisposed = 0;
    f.records.get('chair-a').obj.geometry.addEventListener('dispose', () => sharedDisposed++);
    f.records.get('chair-a').obj.material.addEventListener('dispose', () => sharedDisposed++);
    for (let i = 0; i < 5; i++) {
      const cache = f.optimizer.decorCaches.get(f.near); for (const batch of cache.batches) batch.addEventListener('dispose', () => disposed++);
      f.optimizer.invalidateDecor(); capture(f); assert.equal(disposed, i + 1);
    }
    for (const batch of f.optimizer.decorCaches.get(f.near).batches) batch.addEventListener('dispose', () => disposed++);
    f.optimizer.dispose(); assert.equal(disposed, 6); assert.equal(sharedDisposed, 0); assert.equal(f.optimizer.decorCaches.size, 0); assert.equal(f.optimizer.renderFrames.length, 0);
    capture(f); assert.equal(f.optimizer.renderDepth, 0); return { disposed, sharedDisposed };
  });
  await test('嵌套渲染每层独立，内层异常后继续外层，外层异常也恢复原数组和parent', async () => {
    const f = await fixture(), scene = f.town.scene, original = scene.children;
    let outerRef, innerRef;
    f.optimizer.render(() => {
      outerRef = scene.children; const outer = selectedSnapshot(scene);
      assert.throws(() => f.optimizer.render(() => { innerRef = scene.children; assert.notEqual(innerRef, outerRef); throw new Error('nested-draw'); }), /nested-draw/);
      assert.equal(scene.children, outerRef); assert.deepEqual(selectedSnapshot(scene), outer);
      assert.equal(f.optimizer.render(() => 42), 42); assert.equal(scene.children, outerRef);
    });
    assert.equal(scene.children, original); assert.equal(f.optimizer.renderDepth, 0);
    assert.throws(() => f.optimizer.render(() => { f.optimizer.render(() => {}); throw new Error('outer-draw'); }), /outer-draw/);
    assert.equal(scene.children, original); original.forEach(obj => assert.equal(obj.parent, scene));
    assert.equal(f.optimizer.renderDepth, 0); assert.equal(f.optimizer.renderFrames.length, 2);
    for (const frame of f.optimizer.renderFrames) { assert.equal(frame.selected.length, 0); assert.equal(frame.batches.length, 0); assert.equal(frame.replaced.size, 0); }
    return { bufferDepth: f.optimizer.renderFrames.length };
  });
  await test('筛选与批次准备异常不遗留缓冲状态，禁用路径保持直接返回', async () => {
    const f = await fixture(), scene = f.town.scene, original = scene.children, near = f.optimizer.near;
    f.optimizer.near = () => { throw new Error('near-failed'); };
    assert.throws(() => f.optimizer.render(() => {}), /near-failed/);
    assert.equal(scene.children, original); assert.equal(f.optimizer.renderDepth, 0); f.optimizer.near = near;
    const furniture = f.optimizer.furniture; f.optimizer.furniture = () => { throw new Error('furniture-failed'); };
    assert.throws(() => f.optimizer.render(() => {}), /furniture-failed/); assert.equal(f.optimizer.renderDepth, 0); f.optimizer.furniture = furniture;
    capture(f); f.optimizer.enabled = false; assert.equal(f.optimizer.render(() => scene.children), original); assert.equal(f.optimizer.renderDepth, 0);
  });
  await test('直接返回当前绘制列表保留返回值身份和内容，后续绘制不覆盖', async () => {
    const f = await fixture(); let observed;
    const result = f.optimizer.render(() => observed = f.town.scene.children);
    assert.equal(result, observed); assert.ok(result.length > 0);
    const snapshot = Array.from(result); capture(f); assert.deepEqual(Array.from(result), snapshot);
    assert.notEqual(f.optimizer.renderFrames[0].selected, result);
  });
  await test('跨区首帧、远近边界及嵌套结果与旧筛选保持一致', async () => {
    async function run(old) {
      const f = await fixture(old), out = [];
      for (const x of [0, 179, 180, 181, 500, 900, 0]) { f.town.camera.position.x = x; out.push(capture(f)); }
      f.optimizer.render(() => { out.push(selectedSnapshot(f.town.scene)); f.optimizer.render(() => out.push(selectedSnapshot(f.town.scene))); out.push(selectedSnapshot(f.town.scene)); });
      return clone(out);
    }
    const current = await run(false); if (before) assert.deepEqual(current, await run(true)); return { scenarios: current.length };
  });
  await test('跟拍遮挡只裁合批中的目标房屋，门牌随动，切换专用视角原样还原', async () => {
    const { town, near, neighbor, base, occlusion, marker, chunk, step, stats, restored } = await cameraFixture();
    const ray = new THREE.Raycaster(town.camera.position.clone(), new THREE.Vector3(0,0,-1), .1, 3);
    assert.equal(occlusion.intersectsOpaqueChunk(chunk, ray), false, '射线没伸到街区');
    ray.far = 12;
    assert.equal(occlusion.intersectsOpaqueChunk(chunk, ray), true, '原房屋可命中');
    assert.equal(step(true), true);
    assert.equal(near.visible, false);
    assert.equal(neighbor.visible, true);
    assert.equal(stats().masked, 1);
    assert.equal(occlusion.hidesDoorMarker(town, marker), true);
    assert.equal(occlusion.intersectsOpaqueChunk(chunk, ray), false, '让出的视线不再命中');
    ray.ray.origin.x = 4;
    assert.equal(occlusion.intersectsOpaqueChunk(chunk, ray), true, '相邻房屋不穿透');
    const groups = chunk.geometry.groups;
    assert.deepEqual(clone(groups.map(g => [g.start, g.count])), [[0, 36], [36, 36]]);
    assert.equal(chunk.material[groups[0].materialIndex].visible, false);
    assert.equal(chunk.material[groups[1].materialIndex], base);
    const clipped = chunk.material;
    assert.throws(() => occlusion.withUncutScene(town, () => {
      assert.equal(chunk.material, base);
      assert.equal(near.visible, true);
      occlusion.withUncutScene(town, () => assert.equal(near.visible, true));
      assert.equal(near.visible, true, '嵌套重拍保持合批可见性');
      throw new Error('测试烘焙异常');
    }), /测试烘焙异常/);
    assert.equal(near.visible, false);
    assert.equal(chunk.material, clipped, '影子烘焙不改变镜头状态');
    const probes = stats().probes;
    for (let i = 0; i < 60; i++) step();
    assert.ok(stats().probes - probes <= 4, '不动时限频');
    assert.equal(chunk.geometry.groups, groups, '驻留期间不重建批次');
    for (const [key, value] of [['cine', () => {}], ['photoOn', true], ['camMode','decor'], ['camMode','title'], ['zone','house'], ['zone','build'], ['zone','park']]) {
      const previous = town[key];
      town[key] = value;
      assert.equal(step(), false);
      restored();
      town[key] = previous;
      assert.equal(step(true), true);
    }
    town.player.root.visible = false;
    step(); restored();
    return { rooms: 2, faces: chunk.geometry.attributes.position.count / 3, modes: 8 };
  });
  await test('跟拍遮挡过渡独立材质可反转，离开释放副本，少动效直接切换', async () => {
    const { town, near, chunk, base, step, stats, restored } = await cameraFixture();
    const camera = town.camera.position;
    assert.equal(step(), true);
    const fade = chunk.material[chunk.geometry.groups[0].materialIndex];
    assert.notEqual(fade, base);
    assert.ok(fade.transparent && fade.opacity < 1 && fade.opacity > 0);
    let disposed = 0;
    fade.addEventListener('dispose', () => disposed++);
    for (let i = 0; i < 16; i++) step();
    assert.equal(near.visible, false);
    assert.equal(base.transparent, false);
    assert.equal(base.opacity, 1);
    camera.x = 20;
    for (let i = 0; i < 9; i++) step();
    assert.ok(near.visible && stats().materials > 0);
    camera.x = 0;
    for (let i = 0; i < 12; i++) step();
    assert.equal(near.visible, false);
    camera.x = 20;
    for (let i = 0; i < 24; i++) step();
    restored();
    assert.equal(disposed, 1);
    town.photoOn = true; step();
    camera.x = 0; town.photoOn = false;
    assert.equal(step(false, true), true);
    assert.equal(near.visible, false);
    assert.equal(stats().materials, 0);
    town.photoOn = true; step(); restored();
    return { disposed, probes: stats().probes };
  });
  await test('实际buildIsland水面：全局标记不改模型或着色器，每帧少一次Box3计算', async () => {
    const current = await loadIsland(false), old = before ? await loadIsland(true) : null;
    assert.equal(current.water.userData.renderGlobal, true);
    const shape = water => ({ type: water.geometry.type, parameters: water.geometry.parameters, pos: water.position.toArray(), rotation: water.rotation.toArray(),
      vertex: water.material.vertexShader, fragment: water.material.fragmentShader, transparent: water.material.transparent });
    if (old) assert.deepEqual(shape(current.water), shape(old.water));
    async function count(island, oldImplementation) {
      const Optimizer = await optimizerType(oldImplementation, totals()), optimizer = new Optimizer({ ...island.town, camera: new THREE.PerspectiveCamera(), decors: {} });
      let calls = 0; const set = optimizer.box.setFromObject; optimizer.box.setFromObject = function (...args) { calls++; return set.apply(this, args); };
      for (let i = 0; i < 60; i++) assert.equal(optimizer.near(island.water, [-500, 0, 500, 1500][i % 4]), true);
      return calls;
    }
    const currentCalls = await count(current, false), oldCalls = old ? await count(old, true) : null;
    assert.equal(currentCalls, 0); if (old) assert.equal(oldCalls, 60);
    return { frames: 60, currentBoxCalls: currentCalls, beforeBoxCalls: oldCalls };
  });
  const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const report = { pass: true, scope: 'Pure Node + real Three, deterministic behavior/counts only; no GPU/timing/device conclusions',
    baseline: before, files: [sourcePath, sceneryPath].map(file => ({ file, current: hash(path.join(root, file)), before: before && hash(path.join(before, file)) })), checks };
  if (process.env.SCENE_QA_OUT) { fs.mkdirSync(process.env.SCENE_QA_OUT, { recursive: true }); fs.writeFileSync(path.join(process.env.SCENE_QA_OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n'); }
  console.log(`Scene performance checks: ${checks.length} passed; baseline ${before ? 'enabled' : 'not requested'}.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
