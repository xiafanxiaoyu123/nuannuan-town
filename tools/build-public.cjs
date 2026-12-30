'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'output');
fs.mkdirSync(out, { recursive: true });
const dest = fs.mkdtempSync(path.join(out, 'build-'));
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const fingerprint = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function prepareHosts(source) {
  const hosts = ['dist', path.join('desktop', 'dist')];
  const entries = folder => fs.readdirSync(folder, { withFileTypes: true }).flatMap(item => {
    const file = path.join(folder, item.name);
    if (item.isDirectory()) return entries(file);
    assert(item.isFile(), 'Not a regular file: ' + file);
    return [path.relative(source, file)];
  });
  const files = entries(source);
  for (const name of hosts) {
    const folder = path.join(root, name);
    if (!fs.existsSync(folder)) continue;
    assert(!fs.lstatSync(folder).isSymbolicLink(), name);
    const existing = fs.readdirSync(folder);
    assert(!existing.length || existing.includes('build-manifest.json'),
      name + ' already contains other files. Move it to a safe location before continuing.');
  }
  for (const name of hosts) {
    const folder = path.join(root, name);
    const staged = fs.mkdtempSync(path.join(dest, 'host-'));
    for (const file of files) {
      const target = path.join(staged, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(source, file), target, fs.constants.COPYFILE_EXCL);
      assert.equal(fingerprint(target), fingerprint(path.join(source, file)), file);
    }
    const backup = path.join(dest, 'previous', name);
    if (fs.existsSync(folder)) {
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.renameSync(folder, backup);
      console.log('Previous host files saved at', backup);
    }
    try {
      fs.renameSync(staged, folder);
    } catch (error) {
      if (fs.existsSync(backup) && !fs.existsSync(folder)) fs.renameSync(backup, folder);
      throw error;
    }
    console.log('Prepared', files.length, 'files for', name);
  }
}

for (const [tool, name] of [['build_dist', 'esm'], ['build_single', 'web']]) {
  const to = path.join(dest, name);
  const result = spawnSync(python, ['-B', '-X', 'utf8', 'tools/' + tool + '.py', '--out', to],
    { cwd: root, stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
  const manifest = JSON.parse(fs.readFileSync(path.join(to, 'build-manifest.json'), 'utf8'));
  assert.equal(manifest.version, require('../package.json').version);
  assert.equal(manifest.kind, name);
  for (const [file, digest] of Object.entries(manifest.sourceSha256)) assert.equal(fingerprint(path.join(root, file)), digest, file);
  for (const [file, digest] of Object.entries(manifest.files)) assert.equal(fingerprint(path.join(to, file)), digest, file);
  console.log(name, 'verified', Object.keys(manifest.files).length, 'files');
}
if (process.argv.includes('--hosts')) prepareHosts(path.join(dest, 'esm'));
console.log('Local build', dest);
