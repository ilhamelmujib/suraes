// The agent of Hermes Agent (`hermes acp`, the Agent Client Protocol: JSON-RPC lines on
// stdin/stdout), started through `hermes-here`, which runs it in a sandbox that
// lets it write only in the project folder. ACP's message and thought chunks become
// `piece` and `thinking`, its tool calls `tool` and `result`, a permission request with
// a diff an `edit` (Accept/Reject), any other permission request a `permission`.

import {spawn} from 'node:child_process';
import type {ChildProcessWithoutNullStreams} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AgentBackend,
  AgentCapabilities,
  AgentEvent,
  AgentExit,
  AgentModel,
  Choice,
  Disposable,
  Image,
  QuestionId,
} from '../../../chat-core/src/index.ts';
import {Listeners, keepTail} from './listeners.ts';

/** ACP's JSON as Hermes sends it: read field by field, never trusted to have a shape. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AcpJson = any;
interface AcpOption {
  readonly optionId: string;
  readonly name: string;
  readonly kind: string;
}
/** Hermes's approval of edits in a session: made without asking, or asked. */
type EditPolicy = 'workspace_session' | 'ask';

/** Words for the kinds of ACP tool calls, for the chat's step lines. */
const VERBS: Record<string, string> = {
  read: 'Read',
  edit: 'Edit',
  delete: 'Delete',
  move: 'Move',
  search: 'Search',
  execute: 'Run',
  think: 'Think',
  fetch: 'Fetch',
};

/** The text of an ACP content list: its text blocks, then its diffs as paths. */
function textOf(content: AcpJson): string {
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const c of content as AcpJson[]) {
    if (c.type === 'content' && c.content && c.content.type === 'text')
      parts.push(c.content.text);
    else if (c.type === 'diff') parts.push(`(change to ${c.path})`);
  }
  return parts.join('\n');
}

function lastLines(text: string): string {
  return text.trim().split('\n').slice(-3).join('\n');
}

export class HermesAgent implements AgentBackend {
  readonly command: string;
  /** The folder Hermes works in, and the only one it may write. */
  readonly project: string;
  private readonly env: NodeJS.ProcessEnv;
  private readonly args: readonly string[];
  /** Hermes's edit approval policy for each session. */
  private editPolicy: EditPolicy = 'ask';
  private policySet = false;
  private child: ChildProcessWithoutNullStreams | undefined;
  private readonly events = new Listeners<AgentEvent>();
  private readonly exits = new Listeners<AgentExit>();
  ready = false;
  private busy = false;
  private buffer = '';
  private stderr = '';
  private nextId = 1;
  /** Our requests that wait for an answer, by JSON-RPC id. */
  private readonly waiting = new Map<
    number,
    {resolve: (value: AcpJson) => void; reject: (err: Error) => void}
  >();
  /** Hermes's permission requests that wait for the programmer, by our question id. */
  private readonly asks = new Map<
    QuestionId,
    {rpc: unknown; options: AcpOption[]}
  >();
  private askIds = 0;
  sessionId: string | undefined;
  /** Whether a message may have images, and whether an old session can be opened again. */
  private images = false;
  private canLoad = false;
  private replaying = false;
  /** The model Hermes answers with: its name in Hermes's list, and its id. */
  model: string | undefined;
  modelId: string | undefined;
  /** Hermes's list of models, and the one chosen for each session (none: Hermes's own). */
  private options: AgentModel[] = [];
  private wanted: string | undefined;
  private size: number | undefined;
  private used = 0;
  private started = 0;
  private readonly prepare: (() => Promise<void>) | undefined;
  /** The start that is being prepared; dispose() forgets it. */
  private preparing: Promise<void> | undefined;

  /**
   * @param command `hermes-here` (the sandboxed launcher)
   * @param project the folder Hermes works in, and the only one it may write
   * @param prepare awaited before each start; its failure is shown instead of a start
   */
  constructor(
    command: string,
    project: string,
    env: NodeJS.ProcessEnv = process.env,
    args: readonly string[] = ['acp'],
    prepare?: () => Promise<void>,
  ) {
    this.prepare = prepare;
    this.command = command;
    this.project = project;
    this.env = env;
    this.args = args;
  }

  get capabilities(): AgentCapabilities {
    return {images: this.images, loadSession: this.canLoad};
  }

  onEvent(listener: (e: AgentEvent) => void): Disposable {
    return this.events.add(listener);
  }

  onExit(listener: (x: AgentExit) => void): Disposable {
    return this.exits.add(listener);
  }

  private emit(e: AgentEvent): void {
    this.events.fire(e);
  }

  start(): void {
    if (this.child || this.preparing) return;
    if (!this.prepare) {
      this.launch();
      return;
    }
    this.emit({type: 'loading', stage: 'model'});
    const preparing = (this.preparing = this.prepare().then(
      () => {
        if (this.preparing !== preparing) return;
        this.preparing = undefined;
        this.launch();
      },
      (err: Error) => {
        if (this.preparing !== preparing) return;
        this.preparing = undefined;
        this.emit({type: 'error', message: err.message});
      },
    ));
  }

  private launch(): void {
    this.ready = false;
    this.busy = false;
    this.buffer = '';
    this.stderr = '';
    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn(this.command, this.args, {
        env: {...this.env, HERMES_PROJECT: this.project},
        cwd: this.project,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      this.emit({
        type: 'error',
        message: `cannot start ${this.command}: ${(err as Error).message}`,
      });
      return;
    }
    this.child = child;
    // it may end just before a write: its exit says so, not the broken pipe
    child.stdin.on('error', () => {});
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (data: string) => this.onData(data));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (data: string) => {
      // Hermes logs on stderr: only the last lines are kept, for when it stops
      this.stderr = keepTail(this.stderr + data);
    });
    child.on('error', (err: NodeJS.ErrnoException) => {
      this.emit({
        type: 'error',
        message:
          err.code === 'ENOENT'
            ? `\`${this.command}\` was not found: install Hermes and hermes-here, or set "suraes.chat.hermesPath".`
            : err.message,
      });
    });
    child.on('exit', (code, signal) => {
      if (this.child !== child) return;
      this.child = undefined;
      this.ready = false;
      this.busy = false;
      for (const w of this.waiting.values())
        w.reject(new Error('Hermes stopped'));
      this.waiting.clear();
      this.asks.clear();
      // the launcher's own refusal (another Hermes outside the sandbox) is its first line
      const why =
        this.stderr.split('\n').find(l => l.startsWith('hermes-here:')) ||
        lastLines(this.stderr);
      this.exits.fire({code, signal, stderr: why});
    });
    this.emit({type: 'loading', stage: 'model'});
    this.open().catch((err: Error) =>
      this.emit({
        type: 'error',
        message: `Hermes did not start: ${err.message}`,
      }),
    );
  }

  /** Initializes ACP and opens a session on the project. */
  private async open(): Promise<void> {
    const init = await this.request('initialize', {
      protocolVersion: 1,
      // files and terminals stay Hermes's own (inside its sandbox), not VS Code's
      clientCapabilities: {
        fs: {readTextFile: false, writeTextFile: false},
        terminal: false,
      },
      clientInfo: {name: 'suraes-vscode', version: '0.4.0'},
    });
    const caps = (init && init.agentCapabilities) || {};
    this.images = Boolean(
      caps.promptCapabilities && caps.promptCapabilities.image,
    );
    this.canLoad = Boolean(caps.loadSession);
    await this.newSession();
    this.ready = true;
    this.emit({
      type: 'ready',
      device: 'hermes',
      model: this.model,
      modelId: this.modelId,
    });
  }

  private async newSession(): Promise<void> {
    const s = await this.request('session/new', {
      cwd: this.project,
      mcpServers: [],
    });
    this.sessionId = s.sessionId;
    this.setModel(s && s.configOptions);
    await this.applyEditPolicy();
    await this.applyModel();
    this.used = 0;
    this.size = 0;
  }

  models(): readonly AgentModel[] {
    return this.options;
  }

  /** Hermes answers with `id` (a value of its list) in this session and the next ones. */
  async chooseModel(id: string): Promise<boolean> {
    this.wanted = id || undefined;
    if (!this.sessionId) return true;
    return this.applyModel();
  }

  /** Tells Hermes the model chosen, unless it uses it already. Hermes takes a model of
   *  a provider of its config also when its list does not name it (a combo made in
   *  9router after Hermes was set up); false when it refused. */
  private async applyModel(): Promise<boolean> {
    const id = this.wanted;
    if (!this.sessionId || !id || id === this.modelId) return true;
    try {
      const r = await this.request('session/set_config_option', {
        sessionId: this.sessionId,
        configId: 'model',
        value: id,
      });
      this.setModel(r && r.configOptions);
      return this.modelId === id;
    } catch {
      return false;
    }
  }

  /** Tells Hermes the edit approval policy of the session (Hermes asks by default). A
   *  Hermes that cannot set it goes on asking. */
  private async applyEditPolicy(): Promise<void> {
    if (!this.sessionId) return;
    // a new session asks already
    if (this.editPolicy === 'ask' && !this.policySet) return;
    try {
      await this.request('session/set_config_option', {
        sessionId: this.sessionId,
        configId: 'edit_approval_policy',
        value: this.editPolicy,
      });
      this.policySet = this.editPolicy !== 'ask';
    } catch {
      // (it asks before each edit)
    }
  }

  /** Takes the model Hermes answers with from its settings (`configOptions`, as Zed shows
   *  them): its name in Hermes's list ("hermes-combo", "OpenRouter · z-ai/glm-5.3"), and
   *  its id ("custom:9router:hermes-combo"). Says `model` when it changed. */
  private setModel(options: AcpJson): void {
    const o = Array.isArray(options)
      ? options.find((x: AcpJson) => x && x.id === 'model')
      : undefined;
    if (!o || typeof o.currentValue !== 'string' || !o.currentValue) return;
    if (Array.isArray(o.options)) {
      this.options = o.options
        .filter(
          (x: AcpJson) =>
            x && typeof x.value === 'string' && typeof x.name === 'string',
        )
        .map((x: AcpJson) => ({name: x.name as string, id: x.value as string}));
    }
    const named = (o.options || []).find(
      (x: AcpJson) => x && x.value === o.currentValue,
    );
    const name = (named && named.name) || o.currentValue.split(':').pop();
    if (name === this.model && o.currentValue === this.modelId) return;
    this.model = name;
    this.modelId = o.currentValue;
    if (this.ready) this.emit({type: 'model', name, id: o.currentValue});
  }

  /** Opens Hermes's session `id` again (a conversation of an earlier window): Hermes
   *  knows what was said. Its replay of the conversation is not drawn again. False when
   *  Hermes cannot (it does not keep sessions, or that one is gone): a new one is open. */
  async load(id: string | undefined): Promise<boolean> {
    if (!this.ready || !this.canLoad || !id) return false;
    this.stop();
    this.replaying = true;
    try {
      const s = await this.request('session/load', {
        sessionId: id,
        cwd: this.project,
        mcpServers: [],
      });
      this.sessionId = id;
      this.setModel(s && s.configOptions);
      await this.applyEditPolicy();
      await this.applyModel();
      this.used = 0;
      return true;
    } catch {
      await this.newSession().catch(() => {});
      return false;
    } finally {
      this.replaying = false;
    }
  }

  private request(method: string, params: object): Promise<AcpJson> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      if (!this.write({jsonrpc: '2.0', id, method, params})) {
        reject(new Error('Hermes is not running'));
        return;
      }
      this.waiting.set(id, {resolve, reject});
    });
  }

  private write(message: object): boolean {
    if (!this.child || !this.child.stdin.writable) return false;
    this.child.stdin.write(JSON.stringify(message) + '\n');
    return true;
  }

  private onData(data: string): void {
    this.buffer += data;
    let i;
    while ((i = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, i).trim();
      this.buffer = this.buffer.slice(i + 1);
      if (!line) continue;
      let m: AcpJson;
      try {
        m = JSON.parse(line);
      } catch {
        this.stderr = keepTail(this.stderr + line + '\n');
        continue;
      }
      if (m.method && m.id !== undefined) this.onRequest(m);
      else if (m.method) this.onNotification(m);
      else if (m.id !== undefined && this.waiting.has(m.id)) {
        const w = this.waiting.get(m.id);
        this.waiting.delete(m.id);
        if (!w) continue;
        if (m.error) w.reject(new Error(m.error.message || 'error'));
        else w.resolve(m.result || {});
      }
    }
  }

  /** A request of Hermes: a permission to ask the programmer; nothing else is offered. */
  private onRequest(m: AcpJson): void {
    if (m.method !== 'session/request_permission') {
      this.write({
        jsonrpc: '2.0',
        id: m.id,
        error: {code: -32601, message: `${m.method} is not offered`},
      });
      return;
    }
    const p = m.params || {};
    const call = p.toolCall || {};
    const options: AcpOption[] = p.options || [];
    const id = ++this.askIds;
    this.asks.set(id, {rpc: m.id, options});
    const diff = (call.content || []).find((c: AcpJson) => c.type === 'diff');
    if (diff) {
      this.emit({
        type: 'edit',
        id,
        path: this.relative(diff.path),
        old: diff.oldText || '',
        new: diff.newText || '',
        whole: !diff.oldText,
      });
    } else {
      this.emit({
        type: 'permission',
        id,
        title: (call.title || 'Hermes asks for permission')
          .replace(/^terminal: /, '$ ')
          .replace(/^[a-z_]+: /, ''),
        text: textOf(call.content),
        options: options.map(o => ({
          id: o.optionId,
          name: o.name,
          kind: o.kind,
        })),
      });
    }
  }

  private onNotification(m: AcpJson): void {
    if (m.method !== 'session/update' || this.replaying) return;
    const u = (m.params && m.params.update) || {};
    switch (u.sessionUpdate) {
      case 'agent_message_chunk':
        if (u.content && u.content.type === 'text')
          this.emit({type: 'piece', text: u.content.text});
        break;
      case 'agent_thought_chunk':
        if (u.content && u.content.type === 'text')
          this.emit({type: 'thinking', text: u.content.text});
        break;
      case 'tool_call':
        this.emit({
          type: 'tool',
          name: 'hermes',
          id: u.toolCallId,
          verb: VERBS[u.kind] || 'Tool',
          title: (u.title || '').replace(/^[a-z_]+: /, ''),
          ...this.where(u),
        });
        break;
      case 'tool_call_update':
        // the approval steps Hermes reports (perm-check, edit-approval) have no tool line
        if (
          (u.status === 'completed' || u.status === 'failed') &&
          !/^(perm-check|edit-approval)/.test(u.toolCallId || '')
        ) {
          this.emit({
            type: 'result',
            name: 'hermes',
            id: u.toolCallId,
            text: textOf(u.content),
            failed: u.status === 'failed',
          });
        }
        break;
      case 'config_option_update':
        this.setModel(u.configOptions);
        break;
      case 'usage_update':
        if (typeof u.used === 'number') {
          this.used = u.used;
          this.size = u.size || this.size;
          this.emit({type: 'usage', used: this.used, size: this.size});
        }
        break;
    }
  }

  /** `file` as a path in the project ("src/app.css"), as Hermes may name it in full. */
  private relative(file: string): string {
    if (file === '~' || file.startsWith('~/'))
      file = path.join(os.homedir(), file.slice(1));
    if (!path.isAbsolute(file)) return path.normalize(file);
    const rel = path.relative(this.project, file);
    if (!rel.startsWith('..')) return rel;
    // the folder by its real path (macOS: /var is /private/var)
    try {
      return path.relative(fs.realpathSync(this.project), file);
    } catch {
      return rel;
    }
  }

  /** The file (and line) a tool call is about, when it is one file of the project. */
  private where(u: AcpJson): {path?: string; line?: number} {
    // a search names a folder: only reading and editing name one file
    if (u.kind !== 'read' && u.kind !== 'edit') return {};
    const loc =
      Array.isArray(u.locations) && u.locations.length === 1
        ? u.locations[0]
        : undefined;
    if (!loc || typeof loc.path !== 'string' || !loc.path) return {};
    const rel = this.relative(loc.path);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return {};
    return typeof loc.line === 'number' && loc.line > 0
      ? {path: rel, line: loc.line}
      : {path: rel};
  }

  /** Sends a message, with images ({mime, data} in base64) when Hermes takes them; its
   *  answer comes as events, and `done` when Hermes ends its turn. */
  send(text: string, images: readonly Image[] = []): boolean {
    if (!this.ready || this.busy || !this.sessionId) return false;
    const pictures = (images || []).filter(i => i && i.mime && i.data);
    if (pictures.length > 0 && !this.images) return false;
    const prompt: (
      | {type: 'image'; mimeType: string; data: string}
      | {type: 'text'; text: string}
    )[] = pictures.map(i => ({type: 'image', mimeType: i.mime, data: i.data}));
    if (text || prompt.length === 0)
      prompt.push({type: 'text', text: text || ''});
    this.busy = true;
    this.started = Date.now();
    this.request('session/prompt', {sessionId: this.sessionId, prompt}).then(
      (r: AcpJson) => {
        this.busy = false;
        this.emit({
          type: 'done',
          seconds: (Date.now() - this.started) / 1000,
          used: this.used,
          size: this.size,
          stopped: r.stopReason === 'cancelled',
        });
      },
      (err: Error) => {
        this.busy = false;
        this.emit({type: 'error', message: err.message});
      },
    );
    return true;
  }

  /** Ends the turn: Hermes stops, and the questions it asked are withdrawn. */
  stop(): boolean {
    if (!this.sessionId) return false;
    for (const [id, a] of this.asks) {
      this.write({
        jsonrpc: '2.0',
        id: a.rpc,
        result: {outcome: {outcome: 'cancelled'}},
      });
      this.asks.delete(id);
    }
    return this.write({
      jsonrpc: '2.0',
      method: 'session/cancel',
      params: {sessionId: this.sessionId},
    });
  }

  /** Answers the permission request `id` with the option `optionId`. */
  private permit(id: QuestionId, optionId: string | undefined): boolean {
    const a = this.asks.get(id);
    if (!a || !a.options.some(o => o.optionId === optionId)) return false;
    this.asks.delete(id);
    return this.write({
      jsonrpc: '2.0',
      id: a.rpc,
      result: {outcome: {outcome: 'selected', optionId}},
    });
  }

  /** The option of request `id` of a kind (allow_once, reject_once): its id. */
  private optionOf(
    id: QuestionId,
    kinds: readonly string[],
  ): string | undefined {
    const a = this.asks.get(id);
    const o =
      a && kinds.map(k => a.options.find(x => x.kind === k)).find(Boolean);
    return o ? o.optionId : undefined;
  }

  /** Answers the question `id`: an edit is let through (Hermes writes it) or refused
   *  (ACP has no reason to give with it); a permission with one of its options. */
  answer(id: QuestionId, choice: Choice): boolean {
    switch (choice.kind) {
      case 'accept':
        return this.permit(
          id,
          this.optionOf(id, ['allow_once', 'allow_always']),
        );
      case 'reject':
        return this.permit(
          id,
          this.optionOf(id, ['reject_once', 'reject_always']),
        );
      case 'option':
        return this.permit(id, choice.option);
    }
  }

  /** Whether Hermes makes changes in the project without asking; told to its session at
   *  once, and to each new one. */
  async autoEdits(on: boolean): Promise<void> {
    this.editPolicy = on ? 'workspace_session' : 'ask';
    await this.applyEditPolicy();
  }

  /** A new conversation: a new session (Hermes keeps running). */
  reset(): boolean {
    if (!this.ready) return false;
    this.stop();
    this.newSession().catch((err: Error) =>
      this.emit({type: 'error', message: err.message}),
    );
    return true;
  }

  dispose(): void {
    const child = this.child;
    this.child = undefined;
    this.preparing = undefined;
    this.ready = false;
    if (child) {
      child.stdin.end();
      setTimeout(() => child.kill(), 2000).unref();
    }
  }
}
