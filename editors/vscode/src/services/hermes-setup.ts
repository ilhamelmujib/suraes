// Sets up Hermes Agent for the chat on macOS, Linux and Windows, from nothing: 9router (a router on this
// machine) with a key and a combo of free models that need no account, Hermes itself,
// its settings pointed at 9router, and the sandbox that keeps it in the open folder.
// What is there already is kept: each step looks first. No VS Code API here: the
// commands go through `run`, so that it is tested on its own.

import {spawn} from 'node:child_process';
import type {ChildProcessByStdio} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type {Readable} from 'node:stream';
import {executable} from './suraes-bin.ts';

const ROUTER_PORT = 20128;
const ROUTER_URL = `http://localhost:${ROUTER_PORT}/v1`;
const KEY_NAME = 'hermes-key';
export const COMBO = 'hermes-combo';
/** The environment variable of ~/.hermes/.env with Hermes's key to 9router. */
export const KEY_ENV = 'HERMES_9ROUTER_API_KEY';
/** The free models of 9router (opencode, no account), the best for Hermes first. */
export const PREFERRED = [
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
const HERMES_INSTALL_FLAGS = [
  '--non-interactive',
  '--skip-browser',
  '--skip-computer-use',
  '--no-gateway-service',
];

/** The same on Windows (its installer brings git and Python). */
const HERMES_INSTALL_WINDOWS =
  'https://hermes-agent.nousresearch.com/install.ps1';
const HERMES_INSTALL_WINDOWS_FLAGS = [
  '-NonInteractive',
  '-SkipBrowser',
  '-SkipComputerUse',
  '-NoGatewayService',
];

/** How a command of the set-up runs. */
export interface CommandOptions {
  readonly env?: NodeJS.ProcessEnv;
  readonly cwd?: string;
  readonly log?: (text: string) => void;
  readonly signal?: AbortSignal;
  /** Its stdout holds a secret: not logged. */
  readonly quiet?: boolean;
}

/** A command's exit code and stdout. */
export interface CommandResult {
  readonly code: number;
  readonly out: string;
}

/** 9router's answer to one short request. */
export interface RouterAnswer {
  readonly ok: boolean;
  readonly status: number | undefined;
  readonly text: string;
}

type Where = {env?: NodeJS.ProcessEnv; home?: string};

/** What the set-up needs; all but `bundle` have defaults (tests replace them). */
export interface SetupOptions {
  /** The extension's hermes/ folder. */
  readonly bundle: string;
  readonly home?: string;
  readonly env?: NodeJS.ProcessEnv;
  /** The commands' output. */
  readonly log?: (text: string) => void;
  /** The step that starts. */
  readonly step?: (title: string) => void;
  /** Resolves true to go on (asked before Hermes's own model is replaced by 9router's). */
  readonly confirm?: (question: string) => Promise<boolean>;
  readonly run?: (
    command: string,
    args: readonly string[],
    options?: CommandOptions,
  ) => Promise<CommandResult>;
  /** Cancels it. */
  readonly signal?: AbortSignal;
  readonly listening?: (port: number) => Promise<boolean>;
  readonly askRouter?: (key: string, model: string) => Promise<RouterAnswer>;
  readonly findNode?: (where?: Where) => string | undefined;
  readonly platform?: string;
  readonly linux?: LinuxSystem;
  /** Starts a program that stays; gives what stops it. */
  readonly background?: (
    command: readonly string[],
    env: NodeJS.ProcessEnv,
  ) => () => void;
}

/** ~/.local/bin/hermes-here, to the launcher in ~/.hermes. */
function linkLauncher(home: string, link: string, changed: string[]): void {
  const target = path.join(home, '.hermes', 'hermes-here.sh');
  let linked: string | undefined;
  try {
    linked = fs.readlinkSync(link);
  } catch {
    linked = undefined;
  }
  if (linked !== target) {
    fs.mkdirSync(path.dirname(link), {recursive: true});
    if (fs.existsSync(link) || linked !== undefined)
      fs.renameSync(link, `${link}.before-suraes`);
    fs.symlinkSync(target, link);
    changed.push('linked ~/.local/bin/hermes-here');
  }
}

/** What router-setup.js answers. */
interface RouterSetup {
  readonly ok: boolean;
  readonly error?: string;
  readonly key: string;
  readonly models: readonly string[];
  readonly created: {readonly key: boolean; readonly combo: boolean};
}
const NOTHING = {key: '', models: [], created: {key: false, combo: false}};

/** What the set-up did. */
export interface SetupResult {
  readonly changed: string[];
  readonly model: string;
  readonly routerOk: boolean;
  readonly launcher: string;
}

interface SandboxFile {
  readonly from: string;
  readonly to: readonly string[];
  readonly mode: number;
}

/** The files of the sandbox, from the extension's hermes/ folder, and where they go: a
 *  profile of sandbox-exec on macOS, bubblewrap on Linux. */
const SANDBOX_FILES: Record<
  'darwin' | 'linux' | 'win32',
  readonly SandboxFile[]
> = {
  // no sandbox: a hook that asks before each command, in a Hermes profile of its own
  win32: [
    {
      from: 'ask.py',
      to: ['profiles', 'suraes', 'agent-hooks', 'ask.py'],
      mode: 0o644,
    },
  ],
  darwin: [
    {from: 'sandbox.sb', to: ['.hermes', 'sandbox.sb'], mode: 0o644},
    {
      from: 'launchctl',
      to: ['.hermes', 'sandbox-bin', 'launchctl'],
      mode: 0o755,
    },
    {from: 'hermes-here.sh', to: ['.hermes', 'hermes-here.sh'], mode: 0o755},
  ],
  linux: [
    {
      from: 'hermes-here-linux.sh',
      to: ['.hermes', 'hermes-here.sh'],
      mode: 0o755,
    },
  ],
};

/** Whether the set-up works on this system. */
export function canSetUpHermes(platform: string = process.platform): boolean {
  return platform in SANDBOX_FILES;
}

/** The Hermes profile of the chat on Windows. */
const PROFILE = 'suraes';

/** Hermes's folder: ~/.hermes, on Windows %LOCALAPPDATA%\\hermes. */
export function hermesHome({
  home = os.homedir(),
  env = process.env,
  platform = process.platform,
}: {home?: string; env?: NodeJS.ProcessEnv; platform?: string} = {}): string {
  if (platform !== 'win32') return path.join(home, '.hermes');
  const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  return env.HERMES_HOME || path.join(local, 'hermes');
}

/** The launcher the set-up makes: Hermes in its sandbox; on Windows Hermes itself. */
export function defaultLauncher(
  platform: string = process.platform,
  home = os.homedir(),
  env = process.env,
): string {
  return platform === 'win32'
    ? path.join(hermesHome({home, env, platform}), 'bin', 'hermes.exe')
    : path.join(home, '.local', 'bin', 'hermes-here');
}

/** How `launcher` runs Hermes for the chat, in `project`. */
export function hermesCommand(
  launcher: string,
  project: string,
  platform: string = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): {args: string[]; env: NodeJS.ProcessEnv} {
  // 9router tells its free models a working folder of its own (9router's), unless there is
  // an <env> already: this one names the project
  const hint = [
    env.HERMES_ENVIRONMENT_HINT,
    `<env>\n  Working directory: ${project}\n  Workspace root folder: ${project}\n</env>`,
  ];
  env = {...env, HERMES_ENVIRONMENT_HINT: hint.filter(Boolean).join('\n\n')};
  if (platform !== 'win32') return {args: ['acp'], env};
  const profile = path.join(hermesHome({env, platform}), 'profiles', PROFILE);
  return {
    args: ['-p', PROFILE, 'acp'],
    env: {
      ...env,
      HERMES_WRITE_SAFE_ROOT: [project, profile].join(path.delimiter),
    },
  };
}

/** A file in the profile: the set-up gave it a gateway of its own (from 0.6.11). */
const OWN_GATEWAY = 'suraes-own-gateway';

/** The folder the gateway of the profile was started for. */
const folderRecord = (env: NodeJS.ProcessEnv): string =>
  path.join(
    ...[hermesHome({env, platform: 'win32'}), 'profiles', PROFILE],
    'suraes-folder.txt',
  );

/** To await before Hermes starts in `project`. Hermes works through a background process
 *  (its gateway) that outlives it and keeps the folder it was started for. The sandbox's
 *  launcher sees to that on macOS and Linux; on Windows it is done here: the gateway of
 *  the chat's profile, which has one of its own, ends when the folder is another one.
 *  Fails while Hermes is still working there. */
export async function freeHermes(
  launcher: string,
  project: string,
  platform: string = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  run: NonNullable<SetupOptions['run']> = runCommand,
): Promise<void> {
  if (platform !== 'win32') return;
  const record = folderRecord(env);
  let last: string | undefined;
  try {
    last = fs.readFileSync(record, 'utf8');
  } catch {
    // (the first time)
  }
  if (last === project) return;
  // (it refuses, and says so with its exit code, when a conversation is at work)
  const stop = ['-p', PROFILE, 'gateway', 'stop'];
  if ((await run(launcher, stop, {env})).code !== 0)
    throw new Error(
      `Hermes is still working in ${last || 'another project'}, and works in one project at a time. Stop it there first.`,
    );
  // where its commands run
  const cwd = ['-p', PROFILE, 'config', 'set', 'terminal.cwd', project];
  if ((await run(launcher, cwd, {env})).code !== 0)
    throw new Error(`Hermes could not be told to work in ${project}.`);
  fs.writeFileSync(record, project);
}

/** A Linux system: its package manager, and whether AppArmor keeps programs without a
 *  profile from making a sandbox (Ubuntu from 23.10). */
export interface LinuxSystem {
  readonly manager: 'apt-get' | 'dnf' | 'pacman' | 'zypper' | undefined;
  readonly restricted: boolean;
}

function linuxSystem(): LinuxSystem {
  const managers = ['apt-get', 'dnf', 'pacman', 'zypper'] as const;
  let restricted = false;
  try {
    restricted =
      fs
        .readFileSync(
          '/proc/sys/kernel/apparmor_restrict_unprivileged_userns',
          'utf8',
        )
        .trim() === '1';
  } catch {
    // (no such restriction)
  }
  return {
    manager: managers.find(m => executable(path.join('/usr/bin', m))),
    restricted,
  };
}

/** The command that installs `packages`; undefined when the package manager is not known. */
export function packagesCommand(
  {manager, restricted}: LinuxSystem,
  packages: readonly string[],
): string | undefined {
  const names = packages.join(' ');
  switch (manager) {
    case 'apt-get': {
      const install = `apt-get update && apt-get install -y ${names}`;
      if (!restricted) return `sudo sh -c '${install}'`;
      // Ubuntu's own profile for bubblewrap: on in 26.04, only shipped before
      const name = 'bwrap-userns-restrict';
      const on = `/etc/apparmor.d/${name}`;
      const shipped = `/usr/share/apparmor/extra-profiles/${name}`;
      return `sudo sh -c '${install} apparmor-profiles && { test -e ${on} || { cp ${shipped} ${on} && apparmor_parser -r ${on}; }; }'`;
    }
    case 'dnf':
      return `sudo dnf install -y ${names}`;
    case 'pacman':
      return `sudo pacman -S --needed --noconfirm ${names}`;
    case 'zypper':
      return `sudo zypper install -y ${names}`;
    default:
      return undefined;
  }
}

/** The packages Linux lacks for Hermes and its sandbox. bubblewrap is also named when it
 *  is there but may not make a sandbox. */
export async function missingOnLinux(
  run: NonNullable<SetupOptions['run']>,
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  const works = async (command: string, ...args: string[]) =>
    (await run(command, args, {env})).code === 0;
  const missing: string[] = [];
  const probe = ['--ro-bind', '/', '/', '--unshare-pid', '--proc', '/proc'];
  if (!(await works('bwrap', ...probe, 'true'))) missing.push('bubblewrap');
  if (!(await works('git', '--version'))) missing.push('git');
  if (!(await works('curl', '--version'))) missing.push('curl');
  return missing;
}

/** Starts `command` in the background, on its own; gives what stops it and its children. */
function startBackground(
  [program = '', ...args]: readonly string[],
  env: NodeJS.ProcessEnv,
): () => void {
  const child = spawn(program, args, {
    env,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.on('error', () => {});
  child.unref();
  return () => {
    if (!child.pid) return;
    if (process.platform === 'win32') {
      const tree = ['/pid', String(child.pid), '/t', '/f'];
      spawn('taskkill', tree, {stdio: 'ignore', windowsHide: true});
      return;
    }
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      // already gone
    }
  };
}

/** 9router as a service of the user (systemd), started now and at each login; whether
 *  systemd took it. */
async function startWithSystemd(
  run: NonNullable<SetupOptions['run']>,
  home: string,
  env: NodeJS.ProcessEnv,
  command: readonly string[],
): Promise<boolean> {
  const quote = (s: string) =>
    `"${s.replace(/[\\"]/g, '\\$&').replace(/%/g, '%%').replace(/\$/g, '$$$$')}"`;
  const unit = path.join(home, '.config', 'systemd', 'user', '9router.service');
  if (!fs.existsSync(unit)) {
    fs.mkdirSync(path.dirname(unit), {recursive: true});
    fs.writeFileSync(
      unit,
      `[Unit]
Description=9router, a router of AI models on this machine
After=network-online.target

[Service]
ExecStart=${command.map(quote).join(' ')}
Environment=${quote(`PATH=${path.dirname(command[0] ?? '')}:/usr/local/bin:/usr/bin:/bin`)}
Restart=on-failure

[Install]
WantedBy=default.target
`,
    );
  }
  await run('systemctl', ['--user', 'daemon-reload'], {env});
  const enable = ['--user', 'enable', '--now', '9router.service'];
  return (await run('systemctl', enable, {env})).code === 0;
}

/** 9router at each login on Windows: a script in the Startup folder, without a window (its
 *  own autostart does the same, but listens on every network). */
function startAtWindowsLogin(
  env: NodeJS.ProcessEnv,
  command: readonly string[],
): boolean {
  const startup = path.join(
    ...[env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'],
    'Startup',
  );
  if (!path.isAbsolute(startup) || !fs.existsSync(startup)) return false;
  const line = command.map(c => `""${c}""`).join(' ');
  const script = `CreateObject("WScript.Shell").Run "${line}", 0, False\r\n`;
  // UTF-16 with its mark: a user's name may have any letters
  fs.writeFileSync(
    path.join(startup, '9router.vbs'),
    Buffer.from(`\ufeff${script}`, 'utf16le'),
  );
  return true;
}

/** Whether new files may be made in `dir`, or in the nearest folder above it that exists. */
function writable(dir: string): boolean {
  for (let d = dir; ; d = path.dirname(d)) {
    if (fs.existsSync(d) || d === path.dirname(d)) {
      try {
        fs.accessSync(d, fs.constants.W_OK);
        return true;
      } catch {
        return false;
      }
    }
  }
}

/** A version folder's name (v24.2.1) as numbers, to sort by. */
function versionOf(name: string): number[] {
  return (name.match(/\d+/g) || []).map(Number);
}

function newer(a: string, b: string): number {
  const x = versionOf(a);
  const y = versionOf(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const xi = x[i] || 0;
    const yi = y[i] || 0;
    if (xi !== yi) return yi - xi;
  }
  return 0;
}

/** The folder of a `node` (with its `npm`): the PATH, Homebrew, /usr/local, then nvm's
 *  newest, Volta. Undefined when there is none. */
export function findNode({env = process.env, home = os.homedir()}: Where = {}):
  string | undefined {
  if (process.platform === 'win32') return findNodeOnWindows(env);
  const dirs = (env.PATH || '').split(path.delimiter).filter(Boolean);
  dirs.push(
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(home, 'homebrew', 'bin'),
  );
  const nvm = path.join(home, '.nvm', 'versions', 'node');
  try {
    for (const v of fs.readdirSync(nvm).sort(newer))
      dirs.push(path.join(nvm, v, 'bin'));
  } catch {
    // (no nvm)
  }
  dirs.push(path.join(home, '.volta', 'bin'));
  for (const dir of dirs) {
    if (executable(path.join(dir, 'node')) && executable(path.join(dir, 'npm')))
      return dir;
  }
  return undefined;
}

function findNodeOnWindows(env: NodeJS.ProcessEnv): string | undefined {
  // (the variable is "Path" there, and a copy of process.env is case-sensitive)
  const dirs = (env.PATH || env.Path || '').split(path.delimiter);
  dirs.push(
    path.join(env.ProgramFiles || 'C:\\Program Files', 'nodejs'),
    path.join(env.LOCALAPPDATA || '', 'Programs', 'nodejs'),
    env.NVM_SYMLINK || '',
  );
  return dirs.find(
    d =>
      path.isAbsolute(d) &&
      fs.existsSync(path.join(d, 'node.exe')) &&
      fs.existsSync(path.join(d, NPM_CLI)),
  );
}
/** npm as a program of node: `npm` itself is a .cmd there, which needs a shell. */
const NPM_CLI = path.join('node_modules', 'npm', 'bin', 'npm-cli.js');

/** What the system lacks for the set-up, by the name of its package. */
export async function missingPackages(
  run: NonNullable<SetupOptions['run']> = runCommand,
  env: NodeJS.ProcessEnv = process.env,
  platform: string = process.platform,
): Promise<string[]> {
  if (platform === 'linux') return missingOnLinux(run, env);
  if (platform === 'win32') return findNode({env}) ? [] : ['Node.js'];
  return [];
}

/** Whether something listens on localhost:`port`. */
function listening(port: number, timeoutMs = 800): Promise<boolean> {
  return new Promise(resolve => {
    const socket = net.connect({host: '127.0.0.1', port});
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
  });
}

async function waitListening(port: number, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await listening(port)) return true;
    await new Promise(r => setTimeout(r, 500));
  }
  return false;
}

/** `name=value` in the text of a .env file: the line replaced, or added. */
export function withEnvValue(
  text: string,
  name: string,
  value: string,
): string {
  const line = `${name}=${value}`;
  const lines = text ? text.replace(/\n$/, '').split('\n') : [];
  const at = lines.findIndex(l =>
    new RegExp(`^\\s*(export\\s+)?${name}\\s*=`).test(l),
  );
  if (at >= 0) lines[at] = line;
  else lines.push(line);
  return lines.join('\n') + '\n';
}

/** Runs a command, its output to `log` (but for stdout when `quiet`: it holds a secret);
 *  resolves {code, out} (out: stdout). */
export function runCommand(
  command: string,
  args: readonly string[],
  {env, cwd, log, signal, quiet}: CommandOptions = {},
): Promise<CommandResult> {
  return new Promise(resolve => {
    let out = '';
    let child: ChildProcessByStdio<null, Readable, Readable>;
    try {
      child = spawn(command, args, {
        env,
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      log?.(`${command}: ${(err as Error).message}\n`);
      resolve({code: -1, out: ''});
      return;
    }
    const stop = () => child.kill();
    if (signal) signal.addEventListener('abort', stop, {once: true});
    child.stdout.on('data', (d: Buffer) => {
      out += String(d);
      if (!quiet && log) log(String(d));
    });
    child.stderr.on('data', (d: Buffer) => log?.(String(d)));
    child.on('error', err => {
      log?.(`${command}: ${err.message}\n`);
    });
    child.on('close', code => {
      if (signal) signal.removeEventListener('abort', stop);
      resolve({code: code === null ? -1 : code, out});
    });
  });
}

/** One short request to 9router with `key`: whether its free models answer. */
function askRouter(
  key: string,
  model: string,
  timeoutMs = 60000,
): Promise<RouterAnswer> {
  return new Promise(resolve => {
    const body = JSON.stringify({
      model,
      messages: [{role: 'user', content: 'Reply with the word: ok'}],
      max_tokens: 8,
      stream: false,
    });
    const req = http.request(
      `${ROUTER_URL}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: timeoutMs,
      },
      res => {
        let text = '';
        res.on('data', (d: Buffer) => (text += String(d)));
        res.on('end', () =>
          resolve({
            ok: res.statusCode === 200,
            status: res.statusCode,
            text: text.slice(0, 300),
          }),
        );
      },
    );
    req.on('timeout', () => req.destroy(new Error('no answer in time')));
    req.on('error', err => resolve({ok: false, status: 0, text: err.message}));
    req.end(body);
  });
}

/** An error the programmer can act on (`action`: what the view offers to do). */
export class SetupError extends Error {
  readonly action: string | undefined;
  /** With the action 'packages': the command that installs them. */
  readonly command: string | undefined;

  constructor(message: string, action?: string, command?: string) {
    super(message);
    this.action = action;
    this.command = command;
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
 */
export async function setupHermes(o: SetupOptions): Promise<SetupResult> {
  const home = o.home || os.homedir();
  const env = o.env || process.env;
  const log = o.log || (() => {});
  const step = o.step || (() => {});
  const confirm = o.confirm || (async () => true);
  const run =
    o.run ||
    ((cmd: string, args: readonly string[], opts?: CommandOptions) =>
      runCommand(cmd, args, {...opts, log, signal: o.signal}));
  const cancelled = () => {
    if (o.signal && o.signal.aborted) throw new SetupError('Set-up cancelled.');
  };
  const isListening = o.listening || listening;
  const listen = o.listening;
  const waitFor = listen
    ? async (port: number, _ms: number) => listen(port)
    : waitListening;
  const changed: string[] = [];
  const platform = o.platform || process.platform;
  if (platform !== 'darwin' && platform !== 'linux' && platform !== 'win32') {
    throw new SetupError(
      'Setting up Hermes here needs macOS, Linux or Windows. On other systems, install Hermes yourself and set "suraes.chat.hermesPath".',
    );
  }
  const windows = platform === 'win32';

  // 0. on Linux: the sandbox and what Hermes's installer needs, from the system's packages
  if (platform === 'linux') {
    step('Looking for the sandbox (bubblewrap)');
    const missing = await missingOnLinux(run, env);
    if (missing.length > 0) {
      const system = o.linux || linuxSystem();
      const names = missing.join(', ');
      throw new SetupError(
        `Hermes needs ${names} from your system${system.restricted && missing.includes('bubblewrap') ? ', and permission for its sandbox' : ''}.`,
        'packages',
        packagesCommand(system, missing),
      );
    }
  }

  // 1. node, for 9router
  step('Looking for Node.js');
  const nodeDir = (o.findNode || findNode)({env, home});
  if (!nodeDir && windows)
    throw new SetupError(
      'Hermes needs Node.js, for 9router.',
      'packages',
      'winget install --exact --id OpenJS.NodeJS.LTS',
    );
  if (!nodeDir)
    throw new SetupError(
      '9router needs Node.js (version 20 or later). Install it, then set up Hermes again.',
      'node',
    );
  const {Path: windowsPath, ...others} = env;
  // Windows's own PowerShell, which runs the installer, must not get the modules of a
  // PowerShell 7 that VS Code was started from: it fails with them
  if (windows)
    for (const k of Object.keys(others))
      if (k.toLowerCase() === 'psmodulepath') delete others[k];
  const withNode: NodeJS.ProcessEnv = {
    ...others,
    PATH: `${nodeDir}${path.delimiter}${env.PATH || windowsPath || '/usr/bin:/bin'}`,
  };
  const node = path.join(nodeDir, windows ? 'node.exe' : 'node');
  const [npm, ...npmFirst] = windows
    ? [node, path.join(nodeDir, NPM_CLI)]
    : [path.join(nodeDir, 'npm')];

  // 2. 9router
  cancelled();
  step('Installing 9router');
  const globalRoot = async (...where: string[]) =>
    (
      await run(npm, [...npmFirst, 'root', '-g', ...where], {env: withNode})
    ).out.trim();
  let pkg = path.join(await globalRoot(), '9router');
  // a Node.js of the system keeps its packages where only root may write
  const own = ['--prefix', path.join(home, '.local')];
  let where: string[] = [];
  if (
    !fs.existsSync(path.join(pkg, 'cli.js')) &&
    !writable(path.dirname(pkg))
  ) {
    where = own;
    pkg = path.join(await globalRoot(...where), '9router');
  }
  if (!fs.existsSync(path.join(pkg, 'cli.js'))) {
    log(`$ npm install -g ${[...where, '9router'].join(' ')}\n`);
    const r = await run(
      npm,
      [...npmFirst, 'install', '-g', ...where, '9router'],
      {
        env: withNode,
      },
    );
    if (r.code !== 0)
      throw new SetupError(
        'npm could not install 9router (see the output).',
        'log',
      );
    pkg = path.join(await globalRoot(...where), '9router');
    if (!fs.existsSync(path.join(pkg, 'cli.js')))
      throw new SetupError(`9router is not where npm puts it (${pkg}).`, 'log');
    changed.push('installed 9router');
  }

  // 3. 9router running, and at each login (its own launch agent; on Linux a systemd unit),
  // 4. with a key for Hermes and the combo of free models
  cancelled();
  step('Starting 9router');
  const models = async (): Promise<RouterSetup> => {
    const options = {
      keyName: KEY_NAME,
      comboName: COMBO,
      prefer: PREFERRED,
      port: ROUTER_PORT,
    };
    const r = await run(
      node,
      [path.join(o.bundle, 'router-setup.js'), pkg, JSON.stringify(options)],
      {env: withNode, quiet: true},
    );
    let router: RouterSetup;
    try {
      router = JSON.parse(r.out.trim().split('\n').pop() || '');
    } catch {
      router = {ok: false, error: 'no answer', ...NOTHING};
    }
    if (!router.ok) throw new SetupError(`9router: ${router.error}`, 'log');
    if (router.created.key)
      changed.push(`made the key "${KEY_NAME}" in 9router`);
    if (router.created.combo)
      changed.push(
        `made the combo "${COMBO}" (${router.models.length} free models)`,
      );
    return router;
  };
  const ask = o.askRouter || askRouter;
  if (!(await isListening(ROUTER_PORT))) {
    const command = [
      node,
      path.join(pkg, 'cli.js'),
      '--tray',
      '--skip-update',
      '--no-browser',
      // (its default is every network of this machine)
      '--host',
      '127.0.0.1',
    ];
    const background = o.background || startBackground;
    // Its first request to a free model fetches a module that only a new start finds: one
    // run for that, before the one that stays.
    const fetched = path.join(
      ...[home, '.9router', 'runtime', 'node_modules', 'wreq-js'],
    );
    if (!fs.existsSync(fetched)) {
      const stop = background(command, withNode);
      try {
        if (await waitFor(ROUTER_PORT, 60000))
          await ask((await models()).key, COMBO);
      } finally {
        stop();
      }
      for (let i = 0; i < 40 && (await isListening(ROUTER_PORT)); i++)
        await new Promise(r => setTimeout(r, 250));
      cancelled();
    }
    let atLogin = true;
    if (platform === 'linux') {
      atLogin = await startWithSystemd(run, home, withNode, command);
    } else if (windows) {
      atLogin = startAtWindowsLogin(env, command);
      background(command, withNode);
    } else {
      const autostart = path.join(pkg, 'src', 'cli', 'tray', 'autostart.js');
      const script = `require(${JSON.stringify(autostart)}).enableAutoStart(${JSON.stringify(path.join(pkg, 'cli.js'))})`;
      await run(node, ['-e', script], {env: withNode});
    }
    if (!atLogin || !(await waitFor(ROUTER_PORT, 30000))) {
      // not through launchd or systemd: started here, in the background
      atLogin = false;
      background(command, withNode);
      if (!(await waitFor(ROUTER_PORT, 30000)))
        throw new SetupError(
          `9router did not start (nothing on port ${ROUTER_PORT}).`,
          'log',
        );
    }
    changed.push(
      atLogin ? 'started 9router (and at each login)' : 'started 9router',
    );
  }
  cancelled();
  step('Preparing the free models');
  const router = await models();

  // 5. Hermes
  cancelled();
  step('Installing Hermes Agent (a few minutes)');
  const state = hermesHome({home, env, platform});
  const hermes = windows
    ? defaultLauncher(platform, home, env)
    : path.join(home, '.local', 'bin', 'hermes');
  if (!executable(hermes)) {
    // to a file first: a download that breaks off is not run by half
    const install = async (): Promise<CommandResult> => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-install-'));
      try {
        const file = path.join(dir, windows ? 'install.ps1' : 'install.sh');
        const from = windows ? HERMES_INSTALL_WINDOWS : HERMES_INSTALL;
        const get = ['-fsSL', from, '-o', file];
        log(`$ curl ${get.join(' ')}\n`);
        const got = await run('curl', get, {env: withNode});
        if (got.code !== 0) return got;
        const [shell, args] = windows
          ? [
              'powershell.exe',
              [
                '-NoProfile',
                '-ExecutionPolicy',
                'Bypass',
                '-File',
                file,
                ...HERMES_INSTALL_WINDOWS_FLAGS,
              ],
            ]
          : ['/bin/bash', [file, ...HERMES_INSTALL_FLAGS]];
        log(`$ ${path.basename(shell)} ${args.join(' ')}\n`);
        return await run(shell, args, {env: withNode, cwd: home});
      } finally {
        fs.rmSync(dir, {recursive: true, force: true});
      }
    };
    let i = await install();
    if (i.code !== 0) {
      // it downloads a lot: one broken connection must not end the set-up, and it keeps
      // what it has
      cancelled();
      log('— the installer stopped; once more\n');
      i = await install();
    }
    if (i.code !== 0 || !executable(hermes))
      throw new SetupError(
        'The Hermes installer did not finish (see the output).',
        'log',
      );
    changed.push('installed Hermes Agent');
  }

  // 6. Hermes's model: 9router's combo (asked first when Hermes has a model of its own)
  cancelled();
  step('Pointing Hermes at 9router');
  // on Windows a profile of its own: what asks there is not for the user's other Hermes
  const folder = windows ? path.join(state, 'profiles', PROFILE) : state;
  const first = windows ? ['-p', PROFILE] : [];
  const fresh = windows && !fs.existsSync(folder);
  if (fresh) {
    const made = await run(hermes, ['profile', 'create', PROFILE], {
      env: withNode,
    });
    if (made.code !== 0)
      throw new SetupError(
        `hermes profile create ${PROFILE} failed (see the output).`,
        'log',
      );
    changed.push(`made the Hermes profile "${PROFILE}"`);
  }
  const setting = async (name: string): Promise<string> =>
    (
      await run(hermes, [...first, 'config', 'get', name], {env: withNode})
    ).out.trim();
  const set = async (name: string, value: string): Promise<void> => {
    const s = await run(hermes, [...first, 'config', 'set', name, value], {
      env: withNode,
    });
    if (s.code !== 0)
      throw new SetupError(
        `hermes config set ${name} failed (see the output).`,
        'log',
      );
  };
  const current = await setting('model.base_url');
  const provider = await setting('model.provider');
  const usesRouter = current.includes(`:${ROUTER_PORT}`);
  const hasOwn =
    !fresh &&
    !usesRouter &&
    /\S/.test(current + provider) &&
    !/^(auto|none|null)?$/.test(provider) &&
    !/^(none|null)?$/.test(current);
  if (
    !usesRouter &&
    (!hasOwn ||
      (await confirm(
        `Hermes now uses ${current || provider}. Use 9router's free models instead?`,
      )))
  ) {
    const envFile = path.join(folder, '.env');
    let text = '';
    try {
      text = fs.readFileSync(envFile, 'utf8');
    } catch {
      // (a new file)
    }
    fs.mkdirSync(path.dirname(envFile), {recursive: true});
    fs.writeFileSync(envFile, withEnvValue(text, KEY_ENV, router.key), {
      mode: 0o600,
    });
    fs.chmodSync(envFile, 0o600);
    const provider9 = JSON.stringify([
      {
        name: '9router',
        base_url: ROUTER_URL,
        key_env: KEY_ENV,
        model: COMBO,
        models: {[COMBO]: {}},
      },
    ]);
    const settings: [string, string][] = [
      ['model.provider', 'custom'],
      ['model.default', COMBO],
      ['model.base_url', ROUTER_URL],
      ['model.api_key', `\${${KEY_ENV}}`],
      // Hermes needs 64K of context at least
      ['model.context_length', '65536'],
      ['custom_providers', provider9],
      ['terminal.backend', 'local'],
    ];
    for (const [k, v] of settings) await set(k, v);
    changed.push(`set Hermes's model to 9router's "${COMBO}"`);
  }

  // 7. the sandbox (a file of ours that is older is replaced; one changed by hand is kept aside)
  cancelled();
  step(windows ? 'Making Hermes ask first' : 'Installing the sandbox');
  for (const f of SANDBOX_FILES[platform]) {
    const want = fs.readFileSync(path.join(o.bundle, f.from), 'utf8');
    const to = path.join(windows ? state : home, ...f.to);
    let have: string | undefined;
    try {
      have = fs.readFileSync(to, 'utf8');
    } catch {
      have = undefined;
    }
    if (have === want) continue;
    fs.mkdirSync(path.dirname(to), {recursive: true});
    if (have !== undefined) fs.copyFileSync(to, `${to}.before-suraes`);
    fs.writeFileSync(to, want, {mode: f.mode});
    fs.chmodSync(to, f.mode);
    changed.push(`wrote ${windows ? to : `~/${f.to.join('/')}`}`);
  }
  const link = defaultLauncher(platform, home, env);
  if (windows) {
    const hook = path.join(folder, 'agent-hooks', 'ask.py');
    // (Hermes splits the command like a shell: no backslashes, and quotes for spaces)
    const command = `"${hook.replace(/\\/g, '/')}"`;
    const ask = {command, timeout: 60, fail_closed: true};
    // (`hooks` itself is refused once it holds something)
    await set('hooks.pre_tool_call', JSON.stringify([ask]));
    await set('hooks_auto_accept', 'true');
    await set('approvals.mode', 'manual');
    // a gateway of its own, which may be stopped (freeHermes)
    if (!/^true$/i.test(await setting('gateway.standalone'))) {
      await set('gateway.standalone', 'true');
      fs.rmSync(folderRecord(env), {force: true});
    }
    fs.writeFileSync(path.join(folder, OWN_GATEWAY), '');
  } else {
    linkLauncher(home, link, changed);
  }

  // 8. one short question to the free models
  cancelled();
  step('Checking the free models');
  const answer = await ask(router.key, COMBO);
  if (!answer.ok) log(`9router answered ${answer.status}: ${answer.text}\n`);
  return {changed, model: COMBO, routerOk: answer.ok, launcher: link};
}

/** Whether Hermes looks set up: its command, and what keeps it in the open folder. */
export function hermesReady({
  home = os.homedir(),
  launcher,
  platform = process.platform,
  env = process.env,
}: {
  home?: string;
  launcher?: string;
  platform?: string;
  env?: NodeJS.ProcessEnv;
} = {}): boolean {
  if (platform === 'win32') {
    const [hook] = SANDBOX_FILES.win32;
    const state = hermesHome({home, env, platform});
    return (
      fs.existsSync(launcher || defaultLauncher(platform, home, env)) &&
      hook !== undefined &&
      fs.existsSync(path.join(state, ...hook.to)) &&
      fs.existsSync(path.join(state, 'profiles', PROFILE, OWN_GATEWAY))
    );
  }
  return (
    executable(path.join(home, '.local', 'bin', 'hermes')) &&
    executable(launcher || defaultLauncher(platform, home, env))
  );
}
