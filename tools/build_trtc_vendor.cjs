// 把 trtc-sdk-v5 预打包成自包含 ESM 单文件，供 importmap 与工程闭包引用。
// SDK 升级时重跑：node tools/build_trtc_vendor.cjs，并把新 sha256 记入任务卡。
'use strict';
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = path.dirname(require.resolve('esbuild/package.json')) + '/bin/esbuild';
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'node_modules/trtc-sdk-v5/trtc.esm.js');
const outfile = path.join(root, 'vendor-src/trtc/trtc.esm.js');
fs.mkdirSync(path.dirname(outfile), { recursive: true });
execFileSync(process.execPath, [esbuild, source, '--bundle', '--format=esm', '--target=es2020', `--outfile=${outfile}`, '--legal-comments=none'], { stdio: 'inherit' });
const sha = createHash('sha256').update(fs.readFileSync(outfile)).digest('hex');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/trtc-sdk-v5/package.json'), 'utf8'));
console.log(`vendor trtc-sdk-v5@${pkg.version} → vendor-src/trtc/trtc.esm.js (sha256 ${sha.slice(0, 16)}…)`);
