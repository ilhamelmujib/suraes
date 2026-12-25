// hermesSandbox: what a program in the sandbox of Hermes can and cannot do, on this
// system: bubblewrap (hermes-here-linux.sh) or sandbox-exec (sandbox.sb). Skipped where
// there is neither.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const bundle = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hermes');
const linux = process.platform === 'linux';
const works = linux
  ? spawnSync('bwrap', ['--ro-bind', '/', '/', '--unshare-pid', '--proc', '/proc', 'true']).status === 0
  : process.platform === 'darwin';
if (!works) {
  console.log('hermesSandbox: skipped (no sandbox here)');
  process.exit(0);
}

// in the home folder: the sandbox opens the temp folders
const home = fs.mkdtempSync(path.join(fs.realpathSync(os.homedir()), '.hermes-sandbox-test-'));
const write = (file, text = 'secret\n', mode = 0o644) => {
  fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
  fs.writeFileSync(path.join(home, file), text, { mode });
};
try {
  const project = path.join(home, 'work', 'project');
  write('work/project/a.txt', 'mine\n');
  write('work/other/b.txt');
  write('.ssh/id_test');
  write('.gitconfig', '[user]\n');
  write('.cargo/bin/tool');
  // "hermes" runs the probe it gets
  write('.local/bin/hermes', '#!/bin/sh\nshift\nexec /bin/sh -c "$1"\n', 0o755);
  for (const [from, to] of [
    [linux ? 'hermes-here-linux.sh' : 'hermes-here.sh', '.hermes/hermes-here.sh'],
    ['sandbox.sb', '.hermes/sandbox.sb'],
  ])
    write(to, fs.readFileSync(path.join(bundle, from), 'utf8'), 0o755);

  const env = { ...process.env, HOME: home, HERMES_PROJECT: project, SSH_AUTH_SOCK: '/tmp/agent' };
  /** Runs `probe` with sh in the sandbox: whether it succeeded, and its output. */
  const inside = (probe, extra = {}) => {
    // on macOS without hermes-here.sh, which looks at the Hermes that runs on this machine
    const [cmd, args] = linux
      ? [path.join(home, '.hermes/hermes-here.sh'), ['acp', probe]]
      : ['sandbox-exec', ['-f', path.join(home, '.hermes/sandbox.sb'), '-D', `HOME=${home}`, '-D', `PROJECT=${project}`, '/bin/sh', '-c', `cd "${project}"; ${probe}`]];
    const r = spawnSync(cmd, args, { env: { ...env, ...extra }, cwd: project, encoding: 'utf8', timeout: 30000 });
    return { ok: r.status === 0, out: r.stdout + r.stderr };
  };
  const can = (what, probe) => {
    const r = inside(probe);
    assert.ok(r.ok, `can ${what}: ${r.out}`);
  };
  const cannot = (what, probe) => {
    const r = inside(probe);
    assert.ok(!r.ok && !r.out.includes('secret'), `cannot ${what}: ${r.out}`);
  };

  can('read and write the project', 'grep -q mine a.txt && echo x > new.txt && mkdir -p d && mv new.txt d/');
  assert.ok(fs.existsSync(path.join(project, 'd/new.txt')), 'the project is the real one');
  can('keep its state', 'echo x > "$HOME/.hermes/state" && echo x > "$HOME/.cache/c" || { mkdir -p "$HOME/.cache" && echo x > "$HOME/.cache/c"; }');
  assert.ok(fs.existsSync(path.join(home, '.hermes/state')));
  can('use temp files', 'f=$(mktemp) && echo x > "$f"');
  can('read the settings of git', 'cat "$HOME/.gitconfig"');
  cannot('read another project', 'cat "$HOME/work/other/b.txt"');
  cannot('read SSH keys', 'cat "$HOME/.ssh/id_test"');
  cannot('write another project', 'echo x > "$HOME/work/other/b.txt"');
  cannot('write in the home folder', 'echo x >> "$HOME/.gitconfig"');
  cannot('make a file in the home folder', 'echo x > "$HOME/new.txt"');
  cannot('make a file next to the project', 'echo x > ../new.txt');
  cannot('change the tools', 'echo x > "$HOME/.local/bin/hermes"');
  for (const f of ['.hermes/hermes-here.sh', ...(linux ? [] : ['.hermes/sandbox.sb'])]) {
    cannot('change its sandbox', `echo x > "$HOME/${f}"`);
    cannot('replace its sandbox', `echo x > "$HOME/.hermes/x" && mv -f "$HOME/.hermes/x" "$HOME/${f}"`);
    cannot('remove its sandbox', `rm -f "$HOME/${f}" && test ! -e "$HOME/${f}"`);
  }
  assert.equal(fs.readFileSync(path.join(home, 'work/other/b.txt'), 'utf8'), 'secret\n');
  assert.equal(fs.readFileSync(path.join(home, '.gitconfig'), 'utf8'), '[user]\n');

  if (linux) {
    cannot('write in the system', 'echo x > /etc/suraes-test');
    cannot('reach the sockets of the session, systemd or Docker', 'ls /run | grep -v -e systemd -e current-system | grep . || ls /run/systemd 2>/dev/null | grep -v resolve | grep .');
    cannot('reach ssh-agent', 'test -n "$SSH_AUTH_SOCK"');
    can('resolve names', 'cat /etc/resolv.conf');
    const sleeper = spawnSync('sh', ['-c', 'sleep 20 >/dev/null 2>&1 & echo $!'], { encoding: 'utf8' }).stdout.trim();
    cannot('see the programs outside', `kill -0 ${sleeper}`);
    spawnSync('kill', [sleeper]);
    for (const wide of ['/', path.dirname(home)]) {
      const r = inside('true', { HERMES_PROJECT: wide });
      assert.ok(!r.ok && /too wide/.test(r.out), `${wide} is refused: ${r.out}`);
    }
    cannot('write on other disks', 'echo x > /mnt/new.txt');
    // a folder in the temp folder is a project too
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'project-'));
    assert.ok(inside('echo x > here', { HERMES_PROJECT: temp }).ok);
    assert.ok(fs.existsSync(path.join(temp, 'here')));
    fs.rmSync(temp, { recursive: true });
  }
} finally {
  fs.rmSync(home, { recursive: true, force: true });
}
console.log('hermesSandbox: ok');
