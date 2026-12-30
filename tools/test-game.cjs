'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const suites = [
  "canon_record",
  "daily_save",
  "decor_drag",
  "decor_fit",
  "decor_module",
  "diagnostics",
  "draw_diagnostics",
  "fortune_save",
  "homestead_models",
  "homestead_rules",
  "homestead_save",
  "local_play_isolation",
  "scene_performance",
  "style_contest",
  "town_module",
  "town_static_props",
  "ui3_interaction_logic",
  "ui3_save_flags",
  "ui_presentation"
];
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(path|pathext|systemroot|windir|comspec|temp|tmp|lang|lc_all)$/i.test(key)));
const failed = [];
for (const name of suites) {
  const file = path.join(__dirname, 'qa', name + '_checks.cjs');
  if (!fs.existsSync(file)) throw new Error('Missing suite ' + name);
  console.log('\nRunning ' + name);
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', file],
    { cwd: root, env, stdio: 'inherit', windowsHide: true, timeout: 180000 });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0 || result.error) failed.push(name);
}
console.log('\nGame checks passed ' + (suites.length - failed.length) + '/' + suites.length);
if (failed.length) {
  console.error('Failed checks', failed.join(', '));
  process.exitCode = 1;
}
