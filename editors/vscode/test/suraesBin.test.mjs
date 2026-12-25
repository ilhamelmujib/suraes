// suraesBin: where the `suraes` command is found.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { findSuraes } from '../src/services/suraes-bin.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suraes-bin-'));
try {
  const make = (file) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '#!/bin/sh\n');
    fs.chmodSync(file, 0o755);
    return file;
  };
  const home = path.join(dir, 'home');
  const repo = path.join(dir, 'repo');
  const none = { folders: [], env: { PATH: '' }, home };
  assert.equal(findSuraes('/opt/x/suraes', none), '/opt/x/suraes', 'the setting first');
  assert.equal(findSuraes('~/bin/suraes', none), path.join(home, 'bin/suraes'));
  assert.equal(findSuraes('', none), 'suraes', 'none found: the command by name');

  const installed = make(path.join(home, '.suraes/bin/suraes'));
  assert.equal(findSuraes('', none), installed);
  assert.equal(findSuraes('suraes', none), installed, "the setting's default is not a choice");
  const built = make(path.join(repo, 'build/suraes'));
  assert.equal(findSuraes('', { ...none, folders: [path.join(dir, 'other'), repo] }), built, 'a build in an open folder');
  const onPath = make(path.join(dir, 'pathbin/suraes'));
  assert.equal(findSuraes('', { folders: [repo], env: { PATH: `${path.join(dir, 'empty')}:${path.dirname(onPath)}` }, home }), onPath, 'the PATH first');
  // a file that cannot run is not taken
  fs.chmodSync(onPath, 0o644);
  assert.equal(findSuraes('', { folders: [repo], env: { PATH: path.dirname(onPath) }, home }), built);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('suraesBin: ok');
