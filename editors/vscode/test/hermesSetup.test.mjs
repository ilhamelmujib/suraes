// hermesSetup: the set-up of Hermes from nothing, with the commands faked in a home made here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { setupHermes, hermesReady, findNode, withEnvValue, SetupError, KEY_ENV } from '../src/services/hermes-setup.ts';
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
function machine(home, { hermesModel = '', routerUp = false } = {}) {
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
    if (name === 'bash') {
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
  return { calls, state, run };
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
  assert.ok(m.calls.some((c) => c.startsWith('bash -c set -o pipefail; curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash -s -- --non-interactive') && c.includes('--no-gateway-service')));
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
  // not a Mac
  await assert.rejects(setupHermes({ home: bare, env: {}, platform: 'linux', bundle }), /needs macOS/);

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
