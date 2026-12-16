// Sets up Hermes Agent for the chat on a Mac, from nothing: 9router (a router on this
// machine) with a key and a combo of free models that need no account, Hermes itself,
// its settings pointed at 9router, and the sandbox that keeps it in the open folder.
// What is there already is kept: each step looks first. No VS Code API here: the
// commands go through `run`, so that it is tested on its own.

'use strict';

const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const ROUTER_PORT = 20128;
const ROUTER_URL = `http://localhost:${ROUTER_PORT}/v1`;
const KEY_NAME = 'hermes-key';
const COMBO = 'hermes-combo';
/** The environment variable of ~/.hermes/.env with Hermes's key to 9router. */
const KEY_ENV = 'HERMES_9ROUTER_API_KEY';
/** The free models of 9router (opencode, no account), the best for Hermes first. */
const PREFERRED = [
  'oc/deepseek-v4.1-flash-free',
  'oc/big-pickle',
  'oc/mimo-v2.6-flash-free',
  'oc/nemotron-3.5-super-vl-free',
  'oc/iceman-free',
  'oc/hy4-flash-free',
  'oc/muse-ember-1.1-free',
  'oc/flint-v1.1-free',
  'oc/nemotron-3.5-lightning-free',
  'oc/subq-savant-1.4-free',
];
const HERMES_INSTALL = 'https://hermes-agent.nousresearch.com/install.sh';
/** Its installer without questions, without the browser and the computer-use driver, and
 *  without the service at login (which would run Hermes outside the sandbox). */
const HERMES_INSTALL_FLAGS = '--non-interactive --skip-browser --skip-computer-use --no-gateway-service';
/** The files of the sandbox, from the extension's hermes/ folder, and where they go. */
/** @typedef {{env?: NodeJS.ProcessEnv, cwd?: string, log?: (text: string) => void, signal?: AbortSignal, quiet?: boolean}} RunOptions */
/** @typedef {{ok: boolean, status: number | undefined, text: string}} RouterAnswer */
/**
 * @typedef {object} SetupOptions
 * @property {string} bundle
 * @property {string} [home]
 * @property {NodeJS.ProcessEnv} [env]
 * @property {(text: string) => void} [log]
 * @property {(title: string) => void} [step]
 * @property {(question: string) => Promise<boolean>} [confirm]
 * @property {(command: string, args: readonly string[], options?: RunOptions) => Promise<{code: number, out: string}>} [run]
 * @property {AbortSignal} [signal]
 * @property {(port: number) => Promise<boolean>} [listening]
 * @property {(key: string, model: string) => Promise<RouterAnswer>} [askRouter]
 * @property {(where?: {env?: NodeJS.ProcessEnv, home?: string}) => string | undefined} [findNode]
 * @property {string} [platform]
 */

const SANDBOX_FILES = [
  { from: 'sandbox.sb', to: ['.hermes', 'sandbox.sb'], mode: 0o644 },
  { from: 'launchctl', to: ['.hermes', 'sandbox-bin', 'launchctl'], mode: 0o755 },
  { from: 'hermes-here.sh', to: ['.hermes', 'hermes-here.sh'], mode: 0o755 },
];

/** @param {string} file */
function executable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** A version folder's name (v24.2.1) as numbers, to sort by.
 *  @param {string} name @returns {number[]} */
function versionOf(name) {
  return (name.match(/\d+/g) || []).map(Number);
}

/** @param {string} a @param {string} b */
function newer(a, b) {
  const x = versionOf(a);
  const y = versionOf(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0);
  }
  return 0;
}

/** The folder of a `node` (with its `npm`): the PATH, Homebrew, /usr/local, then nvm's
 *  newest, Volta. Undefined when there is none.
 *  @param {{env?: NodeJS.ProcessEnv, home?: string}} [where] @returns {string | undefined} */
function findNode({ env = process.env, home = os.homedir() } = {}) {
  const dirs = (env.PATH || '').split(path.delimiter).filter(Boolean);
  dirs.push('/opt/homebrew/bin', '/usr/local/bin', path.join(home, 'homebrew', 'bin'));
  const nvm = path.join(home, '.nvm', 'versions', 'node');
  try {
    for (const v of fs.readdirSync(nvm).sort(newer)) dirs.push(path.join(nvm, v, 'bin'));
  } catch {
    // (no nvm)
  }
  dirs.push(path.join(home, '.volta', 'bin'));
  for (const dir of dirs) {
    if (executable(path.join(dir, 'node')) && executable(path.join(dir, 'npm'))) return dir;
  }
  return undefined;
}

/** Whether something listens on localhost:`port`.
 *  @param {number} port @returns {Promise<boolean>} */
function listening(port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    /** @param {boolean} ok */
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
  });
}

/** @param {number} port @param {number} ms */
async function waitListening(port, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await listening(port)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

/** `name=value` in the text of a .env file: the line replaced, or added.
 *  @param {string} text @param {string} name @param {string} value */
function withEnvValue(text, name, value) {
  const line = `${name}=${value}`;
  const lines = text ? text.replace(/\n$/, '').split('\n') : [];
  const at = lines.findIndex((l) => new RegExp(`^\\s*(export\\s+)?${name}\\s*=`).test(l));
  if (at >= 0) lines[at] = line;
  else lines.push(line);
  return lines.join('\n') + '\n';
}

/** Runs a command, its output to `log` (but for stdout when `quiet`: it holds a secret);
 *  resolves {code, out} (out: stdout).
 *  @param {string} command @param {readonly string[]} args
 *  @param {RunOptions} [options] @returns {Promise<{code: number, out: string}>} */
function runCommand(command, args, { env, cwd, log, signal, quiet } = {}) {
  return new Promise((resolve) => {
    let out = '';
    /** @type {import('child_process').ChildProcessByStdio<null, import('stream').Readable, import('stream').Readable>} */
    let child;
    try {
      child = spawn(command, args, { env, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      log && log(`${command}: ${err.message}\n`);
      resolve({ code: -1, out: '' });
      return;
    }
    const stop = () => child.kill();
    if (signal) signal.addEventListener('abort', stop, { once: true });
    child.stdout.on('data', (d) => {
      out += d;
      if (!quiet && log) log(String(d));
    });
    child.stderr.on('data', (d) => log && log(String(d)));
    child.on('error', (err) => {
      log && log(`${command}: ${err.message}\n`);
    });
    child.on('close', (code) => {
      if (signal) signal.removeEventListener('abort', stop);
      resolve({ code: code === null ? -1 : code, out });
    });
  });
}

/** One short request to 9router with `key`: whether its free models answer.
 *  @param {string} key @param {string} model @returns {Promise<RouterAnswer>} */
function askRouter(key, model, timeoutMs = 60000) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ model, messages: [{ role: 'user', content: 'Reply with the word: ok' }], max_tokens: 8, stream: false });
    const req = http.request(
      `${ROUTER_URL}/chat/completions`,
      { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, 'Content-Length': Buffer.byteLength(body) }, timeout: timeoutMs },
      (res) => {
        let text = '';
        res.on('data', (d) => (text += d));
        res.on('end', () => resolve({ ok: res.statusCode === 200, status: res.statusCode, text: text.slice(0, 300) }));
      },
    );
    req.on('timeout', () => req.destroy(new Error('no answer in time')));
    req.on('error', (err) => resolve({ ok: false, status: 0, text: err.message }));
    req.end(body);
  });
}

/** An error the programmer can act on (`action`: what the view offers to do). */
class SetupError extends Error {
  /** @param {string} message @param {string} [action] */
  constructor(message, action) {
    super(message);
    this.action = action;
  }
}

/**
 * Sets up what is missing. `o`:
 * - bundle: the extension's hermes/ folder; home, env (defaults: this user's);
 * - log(text): the commands' output; step(title): the step that starts;
 * - confirm(question): resolves true to go on (asked before Hermes's own model is
 *   replaced by 9router's);
 * - run(command, args, {env, cwd}): runs a command (default: runCommand, logged);
 * - signal: an AbortSignal that cancels it.
 * Resolves {changed: [what was done], model: the combo, routerOk}.
 * @param {SetupOptions} o
 */
async function setupHermes(o) {
  const home = o.home || os.homedir();
  const env = o.env || process.env;
  const log = o.log || (() => {});
  const step = o.step || (() => {});
  const confirm = o.confirm || (async () => true);
  const run = o.run || ((/** @type {string} */ cmd, /** @type {readonly string[]} */ args, /** @type {RunOptions} */ opts) => runCommand(cmd, args, { ...opts, log, signal: o.signal }));
  const cancelled = () => {
    if (o.signal && o.signal.aborted) throw new SetupError('Set-up cancelled.');
  };
  const isListening = o.listening || listening;
  const listen = o.listening;
  const waitFor = listen ? async (/** @type {number} */ port) => listen(port) : waitListening;
  const changed = [];
  if ((o.platform || process.platform) !== 'darwin') {
    throw new SetupError('Setting up Hermes here needs macOS (its sandbox is a macOS one). On other systems, install Hermes yourself and set "suraes.chat.hermesPath".');
  }

  // 1. node, for 9router
  step('Looking for Node.js');
  const nodeDir = (o.findNode || findNode)({ env, home });
  if (!nodeDir) throw new SetupError('9router needs Node.js (version 20 or later). Install it, then set up Hermes again.', 'node');
  const withNode = { ...env, PATH: `${nodeDir}${path.delimiter}${env.PATH || '/usr/bin:/bin'}` };
  const node = path.join(nodeDir, 'node');
  const npm = path.join(nodeDir, 'npm');

  // 2. 9router
  cancelled();
  step('Installing 9router');
  const root = await run(npm, ['root', '-g'], { env: withNode });
  let pkg = path.join(root.out.trim(), '9router');
  if (!fs.existsSync(path.join(pkg, 'cli.js'))) {
    log('$ npm install -g 9router\n');
    const r = await run(npm, ['install', '-g', '9router'], { env: withNode });
    if (r.code !== 0) throw new SetupError('npm could not install 9router (see the output).', 'log');
    pkg = path.join((await run(npm, ['root', '-g'], { env: withNode })).out.trim(), '9router');
    if (!fs.existsSync(path.join(pkg, 'cli.js'))) throw new SetupError(`9router is not where npm puts it (${pkg}).`, 'log');
    changed.push('installed 9router');
  }

  // 3. 9router running, and at each login (its own launch agent)
  cancelled();
  step('Starting 9router');
  if (!(await isListening(ROUTER_PORT))) {
    const autostart = path.join(pkg, 'src', 'cli', 'tray', 'autostart.js');
    const script = `require(${JSON.stringify(autostart)}).enableAutoStart(${JSON.stringify(path.join(pkg, 'cli.js'))})`;
    await run(node, ['-e', script], { env: withNode });
    if (!(await waitFor(ROUTER_PORT, 30000))) {
      // not through launchd: started here, in the background
      const child = spawn(node, [path.join(pkg, 'cli.js'), '--tray', '--skip-update', '--no-browser'], { env: withNode, detached: true, stdio: 'ignore' });
      child.unref();
      if (!(await waitFor(ROUTER_PORT, 30000))) throw new SetupError(`9router did not start (nothing on port ${ROUTER_PORT}).`, 'log');
    }
    changed.push('started 9router (and at each login)');
  }

  // 4. a key for Hermes and the combo of free models
  cancelled();
  step('Preparing the free models');
  const r = await run(node, [path.join(o.bundle, 'router-setup.js'), pkg, JSON.stringify({ keyName: KEY_NAME, comboName: COMBO, prefer: PREFERRED, port: ROUTER_PORT })], { env: withNode, quiet: true });
  let router;
  try {
    router = JSON.parse(r.out.trim().split('\n').pop() || '');
  } catch {
    router = { ok: false, error: 'no answer' };
  }
  if (!router.ok) throw new SetupError(`9router: ${router.error}`, 'log');
  if (router.created.key) changed.push(`made the key "${KEY_NAME}" in 9router`);
  if (router.created.combo) changed.push(`made the combo "${COMBO}" (${router.models.length} free models)`);

  // 5. Hermes
  cancelled();
  step('Installing Hermes Agent (a few minutes)');
  const hermes = path.join(home, '.local', 'bin', 'hermes');
  if (!executable(hermes)) {
    log(`$ curl -fsSL ${HERMES_INSTALL} | bash -s -- ${HERMES_INSTALL_FLAGS}\n`);
    const i = await run('/bin/bash', ['-c', `set -o pipefail; curl -fsSL ${HERMES_INSTALL} | bash -s -- ${HERMES_INSTALL_FLAGS}`], { env: withNode, cwd: home });
    if (i.code !== 0 || !executable(hermes)) throw new SetupError('The Hermes installer did not finish (see the output).', 'log');
    changed.push('installed Hermes Agent');
  }

  // 6. Hermes's model: 9router's combo (asked first when Hermes has a model of its own)
  cancelled();
  step('Pointing Hermes at 9router');
  const current = (await run(hermes, ['config', 'get', 'model.base_url'], { env: withNode })).out.trim();
  const provider = (await run(hermes, ['config', 'get', 'model.provider'], { env: withNode })).out.trim();
  const usesRouter = current.includes(`:${ROUTER_PORT}`);
  const hasOwn = !usesRouter && /\S/.test(current + provider) && !/^(auto|none|null)?$/.test(provider) && !/^(none|null)?$/.test(current);
  if (!usesRouter && (!hasOwn || (await confirm(`Hermes now uses ${current || provider}. Use 9router's free models instead?`)))) {
    const envFile = path.join(home, '.hermes', '.env');
    let text = '';
    try {
      text = fs.readFileSync(envFile, 'utf8');
    } catch {
      // (a new file)
    }
    fs.mkdirSync(path.dirname(envFile), { recursive: true });
    fs.writeFileSync(envFile, withEnvValue(text, KEY_ENV, router.key), { mode: 0o600 });
    fs.chmodSync(envFile, 0o600);
    const provider9 = JSON.stringify([{ name: '9router', base_url: ROUTER_URL, key_env: KEY_ENV, model: COMBO, models: { [COMBO]: {} } }]);
    const settings = [
      ['model.provider', 'custom'],
      ['model.default', COMBO],
      ['model.base_url', ROUTER_URL],
      ['model.api_key', `\${${KEY_ENV}}`],
      // Hermes needs 64K of context at least
      ['model.context_length', '65536'],
      ['custom_providers', provider9],
      ['terminal.backend', 'local'],
    ];
    for (const [k, v] of settings) {
      const s = await run(hermes, ['config', 'set', k, v], { env: withNode });
      if (s.code !== 0) throw new SetupError(`hermes config set ${k} failed (see the output).`, 'log');
    }
    changed.push(`set Hermes's model to 9router's "${COMBO}"`);
  }

  // 7. the sandbox (a file of ours that is older is replaced; one changed by hand is kept aside)
  cancelled();
  step('Installing the sandbox');
  for (const f of SANDBOX_FILES) {
    const want = fs.readFileSync(path.join(o.bundle, f.from), 'utf8');
    const to = path.join(home, ...f.to);
    let have;
    try {
      have = fs.readFileSync(to, 'utf8');
    } catch {
      have = undefined;
    }
    if (have === want) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (have !== undefined) fs.copyFileSync(to, `${to}.before-suraes`);
    fs.writeFileSync(to, want, { mode: f.mode });
    fs.chmodSync(to, f.mode);
    changed.push(`wrote ~/${f.to.join('/')}`);
  }
  const link = path.join(home, '.local', 'bin', 'hermes-here');
  const target = path.join(home, '.hermes', 'hermes-here.sh');
  let linked;
  try {
    linked = fs.readlinkSync(link);
  } catch {
    linked = undefined;
  }
  if (linked !== target) {
    fs.mkdirSync(path.dirname(link), { recursive: true });
    if (fs.existsSync(link) || linked !== undefined) fs.renameSync(link, `${link}.before-suraes`);
    fs.symlinkSync(target, link);
    changed.push('linked ~/.local/bin/hermes-here');
  }

  // 8. one short question to the free models
  cancelled();
  step('Checking the free models');
  const answer = await (o.askRouter || askRouter)(router.key, COMBO);
  if (!answer.ok) log(`9router answered ${answer.status}: ${answer.text}\n`);
  return { changed, model: COMBO, routerOk: answer.ok, launcher: link };
}

/** Whether Hermes looks set up: its command, and the sandboxed launcher.
 *  @param {{home?: string, launcher?: string}} [where] */
function hermesReady({ home = os.homedir(), launcher } = {}) {
  return executable(path.join(home, '.local', 'bin', 'hermes')) && executable(launcher || path.join(home, '.local', 'bin', 'hermes-here'));
}

module.exports = { setupHermes, hermesReady, findNode, withEnvValue, runCommand, SetupError, KEY_ENV, COMBO, PREFERRED };
