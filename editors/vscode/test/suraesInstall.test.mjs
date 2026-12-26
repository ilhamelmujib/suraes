// suraesInstall: installs a release that is served on this machine.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import { findSuraes } from '../src/services/suraes-bin.ts';
import { installSuraes, releaseTarget } from '../src/services/suraes-install.ts';

assert.equal(releaseTarget('darwin', 'arm64'), 'aarch64-macos');
assert.equal(releaseTarget('linux', 'x64'), 'x86_64-linux');
assert.equal(releaseTarget('win32', 'arm64'), 'x86_64-windows');
assert.equal(releaseTarget('freebsd', 'x64'), undefined, 'no release for it');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suraes-install-'));
const target = 'aarch64-macos';
const name = `suraes-1.2.3-${target}`;
const files = new Map();
const server = http.createServer((req, res) => {
  if (req.url === '/releases/latest') return res.writeHead(302, { location: '/releases/tag/v1.2.3' }).end();
  if (req.url === '/releases/tag/v1.2.3') return res.end('x');
  const body = files.get(req.url);
  res.writeHead(body ? 200 : 404).end(body);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const repository = `http://127.0.0.1:${server.address().port}`;

const release = (script, damaged = false) => {
  const command = path.join(dir, name, 'bin/suraes');
  fs.mkdirSync(path.dirname(command), { recursive: true });
  fs.writeFileSync(command, script, { mode: 0o755 });
  const archive = path.join(dir, 'a.tar.gz');
  execFileSync('tar', ['czf', archive, '-C', dir, name]);
  const bytes = fs.readFileSync(archive);
  const sum = createHash('sha256').update(bytes).digest('hex');
  if (damaged) bytes[bytes.length - 1] ^= 1;
  files.set(`/releases/download/v1.2.3/${name}.tar.gz`, bytes);
  files.set('/releases/download/v1.2.3/SHA256SUMS', `${sum}  ${name}.tar.gz\n`);
};
const none = (home) => ({ folders: [], env: { PATH: '' }, home });

try {
  const home = path.join(dir, 'home');
  release('#!/bin/sh\nexit 3\n');
  await assert.rejects(installSuraes({ target, repository, home }), 'a command that does not run');
  release('#!/bin/sh\necho suraes 1.2.3\n', true);
  await assert.rejects(installSuraes({ target, repository, home }), /checksum/);
  assert.equal(findSuraes('', none(home)), 'suraes', 'nothing was installed');

  release('#!/bin/sh\necho suraes 1.2.3\n');
  const installed = await installSuraes({ target, repository, home });
  assert.equal(findSuraes('', none(home)), installed, 'installed where it is looked for');
  assert.equal(await installSuraes({ target, repository, home }), installed, 'again, over the old one');
  assert.deepEqual(fs.readdirSync(path.join(home, '.suraes')), ['bin'], 'nothing is left behind');
  await assert.rejects(installSuraes({ target: 'x86_64-linux', repository, home }), /no download for x86_64-linux/);
} finally {
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('suraesInstall: ok');
