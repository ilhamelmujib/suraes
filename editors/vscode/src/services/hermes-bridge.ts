// Hermes for editors that speak the Agent Client Protocol themselves (Zed, JetBrains):
// they start one agent, not in the project's folder, and open sessions in any folder. The
// sandbox of Hermes is for the folder it starts in, so this program stands between: it
// starts Hermes in the folder of the session and passes the messages on. One folder at a
// time: every Hermes of a user works through one background process (its gateway), in the
// sandbox of the folder that started it, so the Hermes of a folder ends before the one of
// another starts. It also keeps Hermes inside its sandbox: the editor's own files,
// terminals and MCP servers, which are outside, are not offered to it.

import {spawn} from 'node:child_process';
import type {ChildProcessWithoutNullStreams} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {StringDecoder} from 'node:string_decoder';
import {defaultLauncher, freeHermes, hermesCommand} from './hermes-setup.ts';

/** JSON-RPC as it comes: read field by field, never trusted to have a shape. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
type Id = string | number;

/** The id of an `initialize` of ours, for a Hermes the editor does not know about. */
const OWN_INITIALIZE = 'suraes-initialize';
/** The requests that open a session in a folder. */
const OPENS = new Set([
  'session/new',
  'session/load',
  'session/resume',
  'session/fork',
]);

export interface BridgeOptions {
  readonly home: string;
  /** An empty folder: Hermes starts there when the editor's folder is no project. */
  readonly idle: string;
  /** The folder the editor started this program in. */
  readonly cwd: string;
  /** A message for the editor. */
  readonly output: (message: object) => void;
  readonly env?: NodeJS.ProcessEnv;
  readonly platform?: string;
  readonly launcher?: string;
}

/** One line of JSON after another, from chunks that end anywhere. */
export function lines(each: (line: string) => void): (chunk: Buffer) => void {
  const decoder = new StringDecoder('utf8');
  let buffer = '';
  return chunk => {
    buffer += decoder.write(chunk);
    let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (line) each(line);
    }
  };
}

/** Whether `folder` is, or holds, the home folder: too much for Hermes. */
export function tooWide(folder: string, home: string): boolean {
  const toHome = path.relative(folder, home);
  return (
    toHome === '' ||
    !(
      toHome === '..' ||
      toHome.startsWith(`..${path.sep}`) ||
      path.isAbsolute(toHome)
    )
  );
}

/** One running Hermes, for one folder. */
class Hermes {
  readonly folder: string;
  readonly child: ChildProcessWithoutNullStreams;
  /** The editor's requests it has not answered. */
  readonly pending = new Map<Id, Json>();
  /** What waits for its `initialize`; undefined afterwards. */
  waiting: Json[] | undefined = [];
  stderr = '';

  constructor(folder: string, child: ChildProcessWithoutNullStreams) {
    this.folder = folder;
    this.child = child;
  }

  write(message: object): void {
    if (this.child.stdin.writable)
      this.child.stdin.write(JSON.stringify(message) + '\n');
  }

  send(message: Json): void {
    if (message.method && message.id !== undefined)
      this.pending.set(message.id, message);
    if (this.waiting) this.waiting.push(message);
    else this.write(message);
  }

  /** Why it stopped: the launcher's own refusal, else the last it said. */
  why(): string {
    const said = this.stderr.trim().split('\n');
    return (
      said.find(l => l.startsWith('hermes-here:')) ||
      said.slice(-3).join('\n') ||
      'Hermes stopped'
    );
  }

  /** Ends it: by the end of its input, by force when that does not do. */
  stop(): void {
    const {child} = this;
    child.stdin.end();
    const timer = setTimeout(() => {
      if (process.platform === 'win32' && child.pid) {
        const tree = ['/pid', String(child.pid), '/t', '/f'];
        spawn('taskkill', tree, {stdio: 'ignore', windowsHide: true});
      } else child.kill();
    }, 2000);
    child.on('exit', () => clearTimeout(timer));
  }
}

export class HermesBridge {
  private readonly o: BridgeOptions;
  private readonly platform: string;
  private running: Hermes | undefined;
  /** The sessions open in it. */
  private readonly sessions = new Set<string>();
  private turn: Promise<void> = Promise.resolve();
  /** Hermes's questions to the editor, by the id the editor got. */
  private readonly questions = new Map<Id, {hermes: Hermes; id: Id}>();
  private lastQuestion = 0;
  private initialize: Json;

  constructor(options: BridgeOptions) {
    this.o = options;
    this.platform = options.platform || process.platform;
  }

  /** A message of the editor. Those that ask for something go in turn: one that opens
   *  another folder waits for the Hermes before it to end. */
  receive(m: Json): void {
    if (!m || typeof m !== 'object') return;
    if (m.method) {
      this.turn = this.turn
        .then(() => this.handle(m))
        .catch((err: Error) => this.fail(m, err.message));
      return;
    }
    const question = this.questions.get(m.id);
    if (!question) return;
    this.questions.delete(m.id);
    question.hermes.write({...m, id: question.id});
  }

  private async handle(m: Json): Promise<void> {
    const params = m.params || {};
    if (m.method === 'initialize') {
      this.initialize = {
        ...params,
        protocolVersion: 1,
        clientCapabilities: {
          fs: {readTextFile: false, writeTextFile: false},
          terminal: false,
        },
      };
      const first = this.start(this.firstFolder());
      first.pending.set(m.id, m);
      first.write({...m, params: this.initialize});
    } else if (OPENS.has(m.method)) {
      const hermes = await this.forFolder(this.project(params.cwd));
      const sent = {...params, cwd: hermes.folder, mcpServers: []};
      delete sent.additionalDirectories;
      if (params.sessionId && m.method !== 'session/fork')
        this.sessions.add(params.sessionId);
      hermes.send({...m, params: sent});
    } else {
      if (
        params.sessionId &&
        m.method === 'session/prompt' &&
        !this.sessions.has(params.sessionId)
      )
        throw new Error(
          'This conversation has ended: Hermes works in one project at a time. Start a new one.',
        );
      const hermes = this.running || (await this.forFolder(this.firstFolder()));
      hermes.send(m);
    }
  }

  /** Ends Hermes; resolves when it is gone. */
  async stop(): Promise<void> {
    const hermes = this.running;
    if (!hermes) return;
    await new Promise<void>(done => {
      hermes.child.on('close', () => done());
      hermes.stop();
    });
  }

  private fail(m: Json, message: string): void {
    if (m.id !== undefined)
      this.o.output({
        jsonrpc: '2.0',
        id: m.id,
        error: {code: -32000, message},
      });
  }

  /** Where the first Hermes starts: the editor's folder when it may be a project (then the
   *  first session needs no other one). */
  private firstFolder(): string {
    const inHome = path.relative(this.o.home, this.o.cwd);
    if (
      inHome &&
      !inHome.startsWith('..') &&
      !path.isAbsolute(inHome) &&
      fs.existsSync(path.join(this.o.cwd, '.git'))
    )
      return this.o.cwd;
    fs.mkdirSync(this.o.idle, {recursive: true});
    return this.o.idle;
  }

  /** The folder of a session, checked. */
  private project(cwd: unknown): string {
    if (typeof cwd !== 'string' || !path.isAbsolute(cwd))
      throw new Error('Open a project first: Hermes works in its folder.');
    const folder = fs.realpathSync.native(cwd);
    if (tooWide(folder, fs.realpathSync.native(this.o.home)))
      throw new Error(
        `${folder} is too wide for Hermes. Open the folder of one project.`,
      );
    return folder;
  }

  /** The Hermes of `folder`; the one of another folder ends first. */
  private async forFolder(folder: string): Promise<Hermes> {
    const now = this.running;
    if (now?.folder === folder) return now;
    if (
      now &&
      [...now.pending.values()].some(p => p.method === 'session/prompt')
    )
      throw new Error(
        `Hermes is working in ${now.folder}, and works in one project at a time. Stop it there first.`,
      );
    await this.stop();
    await freeHermes(this.launcher(), folder, this.platform, this.o.env);
    const hermes = this.start(folder);
    hermes.write({
      jsonrpc: '2.0',
      id: OWN_INITIALIZE,
      method: 'initialize',
      params: this.initialize,
    });
    return hermes;
  }

  private launcher(): string {
    const launcher =
      this.o.launcher ||
      defaultLauncher(this.platform, this.o.home, this.o.env);
    if (!fs.existsSync(launcher))
      throw new Error('Hermes is not set up here. Run its set-up again.');
    return launcher;
  }

  private start(folder: string): Hermes {
    const env = this.o.env || process.env;
    const launcher = this.launcher();
    const command = hermesCommand(launcher, folder, this.platform, env);
    // (the launcher would take it instead of the folder it starts in)
    const own = {...command.env};
    delete own.HERMES_PROJECT;
    const child = spawn(launcher, command.args, {
      cwd: folder,
      env: own,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const hermes = new Hermes(folder, child);
    this.running = hermes;
    child.stdin.on('error', () => {});
    child.stdout.on(
      'data',
      lines(line => this.said(hermes, line)),
    );
    child.stderr.on('data', (data: Buffer) => {
      hermes.stderr = (hermes.stderr + String(data)).slice(-8000);
    });
    child.on('error', err => {
      hermes.stderr += err.message;
    });
    child.on('close', () => this.ended(hermes));
    return hermes;
  }

  private said(hermes: Hermes, line: string): void {
    let m: Json;
    try {
      m = JSON.parse(line);
    } catch {
      hermes.stderr = (hermes.stderr + line + '\n').slice(-8000);
      return;
    }
    if (!m || typeof m !== 'object') return;
    if (m.method && m.id !== undefined) {
      if (m.method !== 'session/request_permission') {
        const error = {code: -32601, message: `${m.method} is not offered`};
        hermes.write({jsonrpc: '2.0', id: m.id, error});
        return;
      }
      const id = ++this.lastQuestion;
      this.questions.set(id, {hermes, id: m.id});
      this.o.output({...m, id});
    } else if (m.method) {
      // (an id of Hermes's own, which the editor does not know)
      if (m.method !== '$/cancel_request') this.o.output(m);
    } else {
      const asked = hermes.pending.get(m.id);
      hermes.pending.delete(m.id);
      if (m.id === OWN_INITIALIZE || asked?.method === 'initialize') {
        const waiting = hermes.waiting || [];
        hermes.waiting = undefined;
        for (const w of waiting) hermes.write(w);
      }
      if (!asked) return;
      if (OPENS.has(asked.method) && m.result?.sessionId)
        this.sessions.add(m.result.sessionId);
      this.o.output(m);
    }
  }

  private ended(hermes: Hermes): void {
    this.running = undefined;
    this.sessions.clear();
    this.questions.clear();
    for (const m of hermes.pending.values()) this.fail(m, hermes.why());
    hermes.pending.clear();
  }
}
