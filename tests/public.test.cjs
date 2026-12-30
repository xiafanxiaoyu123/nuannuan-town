'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '..');

test('试玩与正常进度的入口分开', async () => {
  const { localPlayEnabled } = await import('../js/core/local-play-mode.js');
  const host = { location: new URL('http://localhost:5173/') };
  assert.equal(localPlayEnabled(host), true);
  assert.equal(localPlayEnabled({ ...host, NikkiNative: {} }), false);
  for (const suffix of ['?sandbox=0', '?slot=review']) {
    host.location.search = suffix;
    assert.equal(localPlayEnabled(host), false);
  }
  assert.equal(localPlayEnabled({location:new URL('file:///game.html')}), false);
});

test('旧版整套试玩物资不能进入常规存档，普通老存档仍可迁移', async () => {
  const { hasLegacyTrialGrants } = await import('../js/shared/save-compat.js');
  const shops = Object.fromEntries(['cafe', 'flower', 'tailor', 'fish', 'bakery'].map(id => [id, { lv: 5, stage: 11, plays: 8 }]));
  const town = {
    house: 3, yardLv: 5, shops, buildQuest: { stage: 3, rewarded: true },
    live: { photo: { camera: true, stick: true, tripod: true } },
    coins: 20305, crops: { wheat: 3 },
  };
  assert.equal(hasLegacyTrialGrants({ ...town, cheat: true, coins: 1_000_000_000 }), false);
  const crops = Object.fromEntries(['tulip', 'pumpkin', 'rose', 'cotton', 'moonflower', 'peach', 'apple', 'lemon', 'orange'].map(id => [id, 9999]));
  assert.equal(hasLegacyTrialGrants({ ...town, crops }), true);
  assert.equal(hasLegacyTrialGrants({ ...town, crops, shops: { ...shops, fish: { lv: 1 } } }), false);
});

test('常见问题能找到对应玩法', async () => {
  const { guideWords, findGuideAnswers } = await import('../js/shared/play-guide.js');
  for (const [phrase, id] of Object.entries({
    '咖啡和奶茶':'cafe', '界面挡视野':'tackle', '好友进屋':'guest', '衣服买完了':'axu', '副厨':'chef', '送菜':'gift',
  })) {
    assert.equal(findGuideAnswers(guideWords(phrase))[0]?.id, id, phrase);
  }
});

test('存档先核验原始字节，损坏时保留原记录', () => {
  const { readStoredSave, validateCloudSave } = require('../server/save-contract.js');
  const row = { payload: '{"coins":5}' };
  row.checksum = createHash('sha256').update(row.payload).digest('hex');
  assert.deepEqual(readStoredSave(row), {coins:5});
  row.payload = '{"coins":6}';
  assert.throws(() => readStoredSave(row), { code:'SAVE_CORRUPTED', status:409 });
  assert.equal(row.payload, '{"coins":6}');
  assert.throws(() => validateCloudSave(null), { code:'SAVE_INVALID' });
});

test('未配置原生服务时保留本机玩法', async () => {
  const account = await import('../js/core/account-transport.js');
  globalThis.NikkiNative = { setOrientation() {} };
  globalThis.location = new URL('https://localhost/');
  try {
    assert.equal(account.apiBase(), '');
    assert.equal(account.serviceMissing(), true);
    await assert.rejects(account.request('/api/auth/me'), {status:503});
  } finally {
    delete globalThis.NikkiNative;
    delete globalThis.location;
  }
});

test('独立本机服务提供静态资源，访客不能写云存档', {timeout:45000}, async t => {
  const staging = path.join(root, 'output');
  fs.mkdirSync(staging, { recursive:true });
  const dir = fs.mkdtempSync(path.join(staging, 'test-'));
  const listener = net.createServer();
  listener.listen(0,'127.0.0.1');
  await once(listener,'listening');
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => /^(PATH|SystemRoot|windir|TEMP|TMP|ComSpec)$/i.test(name)));
  Object.assign(env, {HOST:'127.0.0.1', PORT:String(port), DATA_DIR:dir, AUTH_DB:path.join(dir,'local.sqlite')});
  const server = spawn(process.execPath, ['server.js'], {cwd:root, windowsHide:true, env, stdio:['ignore','pipe','pipe']});
  t.after(async () => {
    if (server.exitCode === null) {
      const stopped = once(server, 'exit');
      server.kill();
      await stopped;
    }
  });
  let log = '';
  server.stdout.on('data', data => { log += data; });
  server.stderr.on('data', data => { log += data; });
  const origin = 'http://127.0.0.1:' + port;
  for (let attempt = 0; attempt < 240 && !log.includes(origin); attempt++) {
    if (server.exitCode !== null) break;
    await delay(75);
  }
  assert(log.includes(origin), '本机服务启动失败 ' + log.slice(-400));
  const request = (name, options={}) => fetch(origin+name, {signal:AbortSignal.timeout(5000), ...options});
  for (const path of ['/', '/js/main.js','/assets/fonts/SmileySans-ui.woff2','/vendor-src/trtc/trtc.esm.js']){
    assert.equal((await request(path, {method:'HEAD'})).status,200,path);
  }
  assert.equal((await (await request('/api/healthz')).json()).ok,true);
  const response = await request('/api/save');
  assert([401,403].includes(response.status));
  const write = await request('/api/save', {method:'PUT',headers:{'Content-Type':'application/json',Origin:origin},body:'{}'});
  assert([401,403].includes(write.status));
  assert(fs.existsSync(env.AUTH_DB));
});
