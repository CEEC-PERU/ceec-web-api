'use strict';
// Launch only the fixed suite with Node's permission model and a scrubbed env.
// This is defense in depth, not an OS-level network sandbox.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const allowed = ['SYSTEMROOT','WINDIR','TEMP','TMP','PATH','COMSPEC','PATHEXT','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE'];
const env = {};
for (const key of allowed) if (process.env[key] !== undefined) env[key] = process.env[key];
const args = ['--permission', ...['src','test','migrations','node_modules','package.json'].map(p => `--allow-fs-read=${path.join(root,p)}`),
  '--require', path.join(root,'test/support/local-isolation.cjs'), path.join(root,'test/support/isolated-suite.cjs')];
const result = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
if (result.error) { process.stderr.write(`${result.error.message}\n`); process.exitCode = 1; }
else process.exitCode = result.status ?? 1;
