// hermesSetup: the set-up of Hermes from nothing, with the commands faked in a home made here.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { setupHermes, canSetUpHermes, freeHermes, hermesCommand, packagesCommand, hermesReady, findNode, withEnvValue, SetupError, KEY_ENV } from '../src/services/hermes-setup.ts';
const bundle = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hermes');

assert.equal(withEnvValue('', 'K', 'v'), 'K=v\n');
assert.equal(withEnvValue('A=1\nexport K=old\nB=2\n', 'K', 'new'), 'A=1\nK=new\nB=2\n', 'replaced in place');
assert.equal(withEnvValue('A=1', 'K', 'v'), 'A=1\nK=v\n');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-setup-'));
const exe = (file, text = '#!/bin/sh\n') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  fs.chmodSync(file, 0o755);
};

/** A fake machine: commands recorded and answered; npm, 9router, and the Hermes installer
 *  make their files as the real ones would. */
function machine(home, { hermesModel = '', routerUp = false, breaks = 0 } = {}) {
  const calls = [];
  const globalRoot = path.join(home, 'npm-global');
  const state = { routerUp, base: hermesModel, asked: [] };
  const run = async (cmd, args, opts) => {
    const name = path.basename(cmd);
    calls.push([name, ...args].join(' '));
    if (name === 'npm' && args[0] === 'root') return { code: 0, out: globalRoot + '\n' };
    if (name === 'npm' && args[0] === 'install') {
      fs.mkdirSync(path.join(globalRoot, '9router'), { recursive: true });
      fs.writeFileSync(path.join(globalRoot, '9router', 'cli.js'), '');
      return { code: 0, out: '' };
    }
    if (name === 'node' && args[0] === '-e') {
      state.routerUp = true;
      return { code: 0, out: '' };
    }
    if (name === 'node' && args[0].endsWith('router-setup.js')) {
      assert.equal(opts && opts.quiet, true, "the key 9router gives is not logged");
      const o = JSON.parse(args[2]);
      assert.equal(o.keyName, 'hermes-key');
      return { code: 0, out: JSON.stringify({ ok: true, key: 'sk-test', combo: o.comboName, models: o.prefer.slice(0, 3), created: { key: true, combo: true } }) + '\n' };
    }
    if (name === 'curl') return { code: 0, out: '' };
    if (name === 'bash') {
      if (breaks-- > 0) return { code: 1, out: '' };
      exe(path.join(home, '.local', 'bin', 'hermes'));
      return { code: 0, out: '' };
    }
    if (name === 'hermes' && args[0] === 'config' && args[1] === 'get') {
      if (args[2] === 'model.base_url') return { code: state.base ? 0 : 1, out: state.base };
      return { code: state.base ? 0 : 1, out: state.base ? 'custom' : '' };
    }
    if (name === 'hermes' && args[1] === 'set') return { code: 0, out: '' };
    return { code: 127, out: '' };
  };
  // 9router started for its first request, then stopped
  const background = (command) => {
    assert.ok(command.includes('127.0.0.1'), 'it listens on this machine only');
    state.routerUp = true;
    calls.push('background start');
    return () => {
      state.routerUp = false;
      calls.push('background stop');
    };
  };
  return { calls, state, run, background };
}

try {
  // a Mac with node only
  const home = path.join(dir, 'fresh');
  exe(path.join(home, 'nodebin', 'node'));
  exe(path.join(home, 'nodebin', 'npm'));
  const m = machine(home);
  const steps = [];
  const result = await setupHermes({
    home,
    env: { PATH: path.join(home, 'nodebin') },
    platform: 'darwin',
    bundle,
    run: m.run,
    background: m.background,
    step: (s) => steps.push(s),
    listening: async () => m.state.routerUp,
    askRouter: async (key, model) => ({ ok: key === 'sk-test' && model === 'hermes-combo', status: 200, text: '' }),
    confirm: async (q) => {
      m.state.asked.push(q);
      return true;
    },
  });
  assert.equal(result.routerOk, true);
  assert.deepEqual(m.state.asked, [], 'no question: Hermes had no model');
  assert.ok(m.calls.includes('npm install -g 9router'));
  assert.ok(m.calls.indexOf('background stop') < m.calls.findIndex((c) => c.startsWith('node -e')), 'the one that stays starts after the first run');
  assert.ok(m.calls.some((c) => c.startsWith('curl -fsSL https://hermes-agent.nousresearch.com/install.sh -o ')));
  assert.ok(m.calls.some((c) => /^bash \S+install\.sh --non-interactive .*--no-gateway-service$/.test(c)));
  assert.ok(m.calls.includes('hermes config set model.default hermes-combo'));
  assert.ok(m.calls.includes(`hermes config set model.api_key \${${KEY_ENV}}`), 'the key by its name, not its value');
  assert.ok(m.calls.includes('hermes config set model.context_length 65536'));
  assert.ok(!m.calls.some((c) => c.includes('sk-test')), 'the key is on no command line');
  const envFile = path.join(home, '.hermes', '.env');
  assert.equal(fs.readFileSync(envFile, 'utf8'), `${KEY_ENV}=sk-test\n`);
  assert.equal(fs.statSync(envFile).mode & 0o777, 0o600, '.env is private');
  assert.equal(fs.readlinkSync(path.join(home, '.local', 'bin', 'hermes-here')), path.join(home, '.hermes', 'hermes-here.sh'));
  assert.equal(fs.statSync(path.join(home, '.hermes', 'sandbox-bin', 'launchctl')).mode & 0o777, 0o755);
  assert.ok(hermesReady({ home }));
  assert.deepEqual(steps.slice(0, 2), ['Looking for Node.js', 'Installing 9router']);

  // again: nothing to do
  const again = machine(home, { hermesModel: 'http://localhost:20128/v1', routerUp: true });
  const second = await setupHermes({ home, env: { PATH: path.join(home, 'nodebin') }, platform: 'darwin', bundle, run: again.run, listening: async () => true, askRouter: async () => ({ ok: true }) });
  assert.deepEqual(second.changed.filter((c) => !c.startsWith('made the')), [], 'nothing changed the second time');
  assert.ok(!again.calls.some((c) => c.startsWith('hermes config set')), 'a Hermes on 9router already is left as it is');

  // Hermes with a model of its own: asked first; "no" keeps it
  const own = machine(home, { hermesModel: 'https://openrouter.ai/api/v1', routerUp: true });
  const third = await setupHermes({
    home,
    env: { PATH: path.join(home, 'nodebin') },
    platform: 'darwin',
    bundle,
    run: own.run,
    listening: async () => true,
    askRouter: async () => ({ ok: true }),
    confirm: async (q) => {
      own.state.asked.push(q);
      return false;
    },
  });
  assert.equal(own.state.asked.length, 1);
  assert.match(own.state.asked[0], /openrouter\.ai/);
  assert.ok(!own.calls.some((c) => c.startsWith('hermes config set')), 'its own model is kept');
  assert.ok(third.routerOk);

  // a sandbox file changed by hand is kept aside, then replaced
  const sb = path.join(home, '.hermes', 'sandbox.sb');
  fs.writeFileSync(sb, ';; mine\n');
  await setupHermes({ home, env: { PATH: path.join(home, 'nodebin') }, platform: 'darwin', bundle, run: again.run, listening: async () => true, askRouter: async () => ({ ok: true }) });
  assert.equal(fs.readFileSync(`${sb}.before-suraes`, 'utf8'), ';; mine\n');
  assert.equal(fs.readFileSync(sb, 'utf8'), fs.readFileSync(path.join(bundle, 'sandbox.sb'), 'utf8'));

  // no node: said so
  const bare = path.join(dir, 'bare');
  await assert.rejects(
    setupHermes({ home: bare, env: { PATH: '' }, platform: 'darwin', bundle, run: machine(bare).run, listening: async () => false, findNode: () => undefined }),
    (err) => err instanceof SetupError && err.action === 'node',
  );
  // router-setup.js with a fake 9router: the models of a new install (0.6.5), and of one
  // that knows the free models of now
  const fakeRouter = (models) => {
    const pkg = fs.mkdtempSync(path.join(dir, '9router-'));
    fs.mkdirSync(path.join(pkg, 'src/cli/api'), { recursive: true });
    fs.writeFileSync(path.join(pkg, 'src/cli/api/client.js'), `const ok = (data) => async () => ({ success: true, data });
module.exports = { configure() {}, getSettings: ok({ requireApiKey: true }), getApiKeys: ok({ keys: [] }), getCombos: ok({ combos: [] }),
  createApiKey: ok({ key: 'k' }), createCombo: async (c) => ({ success: true, data: c }), getAvailableModels: ok({ data: ${JSON.stringify(models)} }) };`);
    const out = execFileSync(process.execPath, [path.join(bundle, 'router-setup.js'), pkg, JSON.stringify({ keyName: 'k', comboName: 'c', prefer: ['oc/a', 'oc/b'] })], { encoding: 'utf8' });
    return JSON.parse(out).models;
  };
  const tools = (contextWindow) => ({ tools: true, contextWindow });
  assert.deepEqual(fakeRouter([{ id: 'oc/new', capabilities: tools(1e6) }]), ['oc/a', 'oc/b', 'oc/new'], 'the preferred ones, though not listed');
  assert.deepEqual(fakeRouter([{ id: 'oc/z', capabilities: tools(1e6) }, { id: 'oc/b', context_length: 2e5, capabilities: { tools: true } }, { id: 'oc/small', capabilities: tools(8000) }, { id: 'x/y', capabilities: tools(1e6) }]), ['oc/b', 'oc/z']);

  // another system
  await assert.rejects(setupHermes({ home: bare, env: {}, platform: 'freebsd', bundle }), /macOS, Linux or Windows/);
  assert.deepEqual(['darwin', 'linux', 'win32', 'freebsd'].map((p) => canSetUpHermes(p)), [true, true, true, false]);

  // Windows from nothing: npm as a program of node, a profile of its own whose hook asks
  // before each command, and 9router in the Startup folder
  const win = path.join(dir, 'win');
  const winEnv = { PATH: '', PSModulePath: 'x', LOCALAPPDATA: path.join(win, 'Local'), APPDATA: path.join(win, 'Roaming') };
  const startup = path.join(winEnv.APPDATA, 'Microsoft/Windows/Start Menu/Programs/Startup');
  fs.mkdirSync(startup, { recursive: true });
  const w = machine(win);
  const state = path.join(winEnv.LOCALAPPDATA, 'hermes');
  const set = {};
  const winRun = async (cmd, args, opts) => {
    const name = path.basename(cmd);
    if (name === 'node.exe' && args[0].endsWith('npm-cli.js')) return w.run('npm', args.slice(1), opts);
    if (name === 'node.exe') return w.run('node', args, opts);
    if (name === 'powershell.exe') {
      assert.ok(!('PSModulePath' in opts.env));
      w.calls.push([name, ...args].join(' '));
      exe(path.join(state, 'bin/hermes.exe'));
      return { code: 0, out: '' };
    }
    if (name === 'hermes.exe') {
      w.calls.push(args.join(' '));
      if (args[0] === 'profile') fs.mkdirSync(path.join(state, 'profiles', args[2]), { recursive: true });
      if (args[3] === 'set') set[args[4]] = args[5];
      return { code: 0, out: '' };
    }
    return w.run(cmd, args, opts);
  };
  assert.ok(!hermesReady({ home: win, env: winEnv, platform: 'win32' }));
  const onWindows = await setupHermes({
    home: win,
    env: winEnv,
    platform: 'win32',
    bundle,
    run: winRun,
    background: w.background,
    findNode: () => path.join(win, 'nodejs'),
    listening: async () => w.state.routerUp,
    askRouter: async () => ({ ok: true }),
    confirm: () => assert.fail('nothing to ask: the profile is new'),
  });
  assert.equal(onWindows.launcher, path.join(state, 'bin/hermes.exe'));
  assert.ok(w.calls.includes('npm install -g 9router'));
  assert.ok(w.calls.some((c) => /^powershell\.exe .*-File \S+install\.ps1 -NonInteractive .*-NoGatewayService$/.test(c)));
  assert.equal(set['model.default'], 'hermes-combo');
  assert.equal(set['approvals.mode'], 'manual');
  const [ask] = JSON.parse(set['hooks.pre_tool_call']);
  assert.equal(ask.fail_closed, true, 'a hook that fails stops the command');
  assert.equal(ask.matcher, undefined, 'it sees every tool');
  assert.ok(fs.existsSync(ask.command.replaceAll('"', '')), 'the hook is where the settings say');
  assert.equal(fs.readFileSync(path.join(state, 'profiles/suraes/.env'), 'utf8'), `${KEY_ENV}=sk-test\n`);
  const vbs = fs.readFileSync(path.join(startup, '9router.vbs'), 'utf16le');
  assert.ok(vbs.includes('""--host"" ""127.0.0.1""", 0, False'), vbs);
  assert.ok(hermesReady({ home: win, env: winEnv, platform: 'win32' }));
  // another folder: the gateway that keeps the first one ends; not while it works
  const stops = [];
  let code = 0;
  const free = (folder, platform = 'win32') =>
    freeHermes('hermes.exe', folder, platform, winEnv, async (c, a) => (stops.push([c, ...a].join(' ')), { code, out: '' }));
  for (const folder of ['/p', '/p', '/q']) await free(folder);
  const stop = 'hermes.exe -p suraes gateway stop';
  const set1 = 'hermes.exe -p suraes config set terminal.cwd ';
  assert.deepEqual(stops, [stop, `${set1}/p`, stop, `${set1}/q`]);
  code = 1;
  await assert.rejects(free('/p'), /still working in \/q/);
  await free('/q');
  await free('/p', 'linux');
  assert.equal(stops.length, 5);
  const how = hermesCommand('hermes.exe', '/p', 'win32', winEnv);
  assert.deepEqual(how.args, ['-p', 'suraes', 'acp']);
  assert.equal(how.env.HERMES_WRITE_SAFE_ROOT.split(path.delimiter)[0], '/p', 'the open folder first: ask.py reads it');
  const linux = hermesCommand('hermes-here', '/p', 'linux', { A: '1', HERMES_ENVIRONMENT_HINT: 'mine' });
  assert.deepEqual([linux.args, linux.env.A], [['acp'], '1']);
  assert.match(linux.env.HERMES_ENVIRONMENT_HINT, /^mine\n\n<env>\n {2}Working directory: \/p\n/, 'the model knows the folder');
  await assert.rejects(
    setupHermes({ home: bare, env: {}, platform: 'win32', bundle, findNode: () => undefined }),
    (err) => err.action === 'packages' && /^winget install .*OpenJS\.NodeJS/.test(err.command),
  );

  // Linux: what the system lacks is named, with the command that installs it
  const ubuntu = { manager: 'apt-get', restricted: true };
  const lacking = (names) => async (cmd) => ({ code: names.includes(cmd) ? -1 : 0, out: '' });
  await assert.rejects(
    setupHermes({ home: bare, env: {}, platform: 'linux', linux: ubuntu, bundle, run: lacking(['bwrap', 'git']) }),
    (err) => {
      assert.equal(err.action, 'packages');
      assert.match(err.message, /bubblewrap, git/);
      assert.match(err.command, /^sudo sh -c 'apt-get update && apt-get install -y bubblewrap git apparmor-profiles && .*apparmor_parser -r [^']*'$/);
      return true;
    },
  );
  assert.equal(packagesCommand({ manager: 'dnf', restricted: false }, ['git']), 'sudo dnf install -y git');
  assert.equal(packagesCommand({ manager: undefined, restricted: false }, ['git']), undefined);

  // Linux from nothing: packages under ~/.local when the system's folder is root's, a
  // service of systemd, and the bubblewrap sandbox
  const tux = path.join(dir, 'tux');
  exe(path.join(tux, 'nodebin', 'node'));
  exe(path.join(tux, 'nodebin', 'npm'));
  // (the first download of Hermes breaks off)
  const l = machine(tux, { breaks: 1 });
  const rootOnly = path.join(dir, 'usr-lib');
  fs.mkdirSync(rootOnly, { mode: 0o555 });
  const linuxRun = async (cmd, args, opts) => {
    if (['bwrap', 'git', 'curl'].includes(cmd)) return { code: 0, out: '' };
    if (cmd === 'systemctl') {
      l.calls.push(['systemctl', ...args].join(' '));
      l.state.routerUp = args.includes('--now');
      return { code: 0, out: '' };
    }
    if (path.basename(cmd) === 'npm' && args[0] === 'root' && !args.includes('--prefix'))
      return { code: 0, out: path.join(rootOnly, 'node_modules') + '\n' };
    return l.run(cmd, args, opts);
  };
  await setupHermes({
    home: tux,
    env: { PATH: path.join(tux, 'nodebin') },
    platform: 'linux',
    linux: ubuntu,
    bundle,
    run: linuxRun,
    background: l.background,
    listening: async () => l.state.routerUp,
    askRouter: async () => ({ ok: true }),
  });
  if (process.getuid() !== 0) assert.ok(l.calls.includes(`npm install -g --prefix ${path.join(tux, '.local')} 9router`));
  assert.equal(l.calls.filter((c) => c.startsWith('bash ')).length, 2, 'the installer is tried again');
  assert.ok(l.calls.includes('systemctl --user enable --now 9router.service'));
  const unit = fs.readFileSync(path.join(tux, '.config/systemd/user/9router.service'), 'utf8');
  assert.match(unit, /^ExecStart="[^"]*\/nodebin\/node" "[^"]*\/9router\/cli\.js" "--tray"/m);
  assert.equal(
    fs.readFileSync(path.join(tux, '.hermes/hermes-here.sh'), 'utf8'),
    fs.readFileSync(path.join(bundle, 'hermes-here-linux.sh'), 'utf8'),
  );
  assert.ok(!fs.existsSync(path.join(tux, '.hermes/sandbox.sb')), 'nothing of the macOS sandbox');
  assert.ok(hermesReady({ home: tux }));

  // cancelled
  const ctl = new AbortController();
  ctl.abort();
  await assert.rejects(
    setupHermes({ home, env: { PATH: path.join(home, 'nodebin') }, platform: 'darwin', bundle, run: again.run, listening: async () => true, signal: ctl.signal }),
    /cancelled/,
  );

  // node found through nvm when it is not on the PATH (the newest version), unless
  // this machine has one where findNode looks first (a CI runner, in /usr/local/bin)
  const nvmHome = path.join(dir, 'nvm');
  for (const v of ['v18.2.0', 'v24.10.1', 'v9.9.9']) {
    exe(path.join(nvmHome, '.nvm', 'versions', 'node', v, 'bin', 'node'));
    exe(path.join(nvmHome, '.nvm', 'versions', 'node', v, 'bin', 'npm'));
  }
  const system = ['/opt/homebrew/bin', '/usr/local/bin'].find((d) =>
    fs.existsSync(path.join(d, 'node')) && fs.existsSync(path.join(d, 'npm')));
  assert.equal(findNode({ env: { PATH: '' }, home: nvmHome }), system ?? path.join(nvmHome, '.nvm', 'versions', 'node', 'v24.10.1', 'bin'));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('hermesSetup: ok');
