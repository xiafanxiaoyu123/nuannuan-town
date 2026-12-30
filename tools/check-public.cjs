'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { inspectModules, cyclesOf } = require('./module_graph.cjs');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const json = name => JSON.parse(read(name));

async function check() {
  const { version } = json('site/releases.json');
  for (const base of ['', 'apk/', 'desktop/']) {
    const manifest = json(base + 'package.json');
    const lock = json(base + 'package-lock.json');
    assert.equal(manifest.version, version, base);
    assert.equal(lock.version, version, base);
    assert.equal(lock.packages[''].version, version, base);
    assert.equal(lock.packages[''].name, manifest.name, base);
  }
  const gradle = read('apk/android/app/build.gradle');
  assert.equal(gradle.match(/\bversionName "([^"]+)"/)?.[1], version);
  assert.match(gradle, /\bversionCode [1-9]\d*\b/);
  for (const f of ['index.html', 'assets/fonts/SmileySans-ui.woff2', 'assets/fonts/OFL.txt',
    'server/gift-catalog.json', 'node_modules/three/build/three.module.js', 'vendor-src/trtc/trtc.esm.js']) {
    assert(fs.statSync(path.join(root, f)).size > 0, f);
  }
  const native = json('apk/capacitor.config.json');
  assert.equal(gradle.match(/applicationId "([^"]+)"/)?.[1], native.appId);
  assert(native.appId.endsWith('.local'));
  const strings = read('apk/android/app/src/main/res/values/strings.xml');
  for (const key of ['package_name', 'custom_url_scheme']) {
    assert(strings.includes('<string name="' + key + '">' + native.appId + '</string>'), key);
  }
  assert(strings.includes('<string name="app_name">' + native.appName + '</string>'));
  const instrumented = read('apk/android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java');
  assert(instrumented.includes('"' + native.appId + '"'));
  const { inputs, warnings } = await inspectModules(root);
  const cycles = cyclesOf(inputs);
  assert.deepEqual(cycles, [], 'Game modules must be acyclic');
  const files = ['server.js', 'server-api.js', 'desktop/main.js', 'desktop/updater.js', 'desktop/preload.js'];
  for (const dir of ['server', 'tools', 'tests']) {
    for (const name of fs.readdirSync(path.join(root, dir))) {
      if (/\.(cjs|js)$/.test(name) && !name.startsWith('web_play')) files.push(dir + '/' + name);
    }
  }
  for (const f of files) {
    if (f === 'tools/gift-catalog-entry.js') {
      require('esbuild').transformSync(read(f), { sourcefile: f, format: 'esm' });
      continue;
    }
    new vm.Script(read(f), { filename: f });
  }
  for (const warning of warnings) console.warn(warning);
  console.log('v' + version, Object.keys(inputs).length, 'module inputs,', files.length, 'Node files,', cycles.length, 'cycles');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
