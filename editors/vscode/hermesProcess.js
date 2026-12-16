// The chat panel's other backend: Hermes Agent (`hermes acp`, the Agent Client Protocol:
// JSON-RPC lines on stdin/stdout), started through `hermes-here`, which runs it in a macOS
// sandbox that lets it write only in the project folder. The same requests and events as
// ChatProcess, so the panel treats both alike: ACP's message and thought chunks become
// `piece` and `thinking`, its tool calls `tool` and `result`, a permission request with a
// diff an `edit` (Accept/Reject), any other permission request a `permission`. No VS Code
// API here, so that the tests can run it with plain Node.

'use strict';

const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');

/** Words for the kinds of ACP tool calls, for the panel's step lines. */
const VERBS = {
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
function textOf(content) {
  if (!Array.isArray(content)) return '';
  const parts = [];
  for (const c of content) {
    if (c.type === 'content' && c.content && c.content.type === 'text') parts.push(c.content.text);
    else if (c.type === 'diff') parts.push(`(change to ${c.path})`);
  }
  return parts.join('\n');
}

class HermesProcess extends EventEmitter {
  /**
   * @param {string} command `hermes-here` (the sandboxed launcher)
   * @param {string} project the folder Hermes works in, and the only one it may write
   * @param {NodeJS.ProcessEnv} [env]
   */
  constructor(command, project, env) {
    super();
    this.command = command;
    this.project = project;
    this.env = env || process.env;
    /** Hermes's edit approval policy for each session: 'workspace_session' (edits in the
     *  project are made without asking), or 'ask'. */
    this.editPolicy = 'ask';
    this.child = undefined;
    this.ready = false;
    this.busy = false;
    this.buffer = '';
    this.stderr = '';
    this.nextId = 1;
    /** Our requests that wait for an answer, by JSON-RPC id. */
    this.waiting = new Map();
    /** Hermes's permission requests that wait for the programmer, by our edit id. */
    this.asks = new Map();
    this.askIds = 0;
    this.sessionId = undefined;
    this.used = 0;
    this.started = 0;
  }

  start() {
    if (this.child) return;
    this.ready = false;
    this.busy = false;
    this.buffer = '';
    this.stderr = '';
    let child;
    try {
      child = spawn(this.command, ['acp'], {
        env: { ...this.env, HERMES_PROJECT: this.project },
        cwd: this.project,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      this.emit('event', { type: 'error', message: `cannot start ${this.command}: ${err.message}` });
      return;
    }
    this.child = child;
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (data) => this.onData(data));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (data) => {
      // Hermes logs on stderr: only the last lines are kept, for when it stops
      this.stderr = (this.stderr + data).slice(-4000);
    });
    child.on('error', (err) => {
      this.emit('event', {
        type: 'error',
        message: err.code === 'ENOENT' ? `\`${this.command}\` was not found: install Hermes and hermes-here, or set "suraes.chat.hermesPath".` : err.message,
      });
    });
    child.on('exit', (code, signal) => {
      if (this.child !== child) return;
      this.child = undefined;
      this.ready = false;
      this.busy = false;
      for (const w of this.waiting.values()) w.reject(new Error('Hermes stopped'));
      this.waiting.clear();
      this.asks.clear();
      // the launcher's own refusal (another Hermes outside the sandbox) is its first line
      const why = this.stderr.split('\n').find((l) => l.startsWith('hermes-here:')) || lastLines(this.stderr);
      this.emit('exit', { code, signal, stderr: why });
    });
    this.emit('event', { type: 'loading', stage: 'model' });
    this.open().catch((err) => this.emit('event', { type: 'error', message: `Hermes did not start: ${err.message}` }));
  }

  /** Initializes ACP and opens a session on the project. */
  async open() {
    const init = await this.request('initialize', {
      protocolVersion: 1,
      // files and terminals stay Hermes's own (inside its sandbox), not VS Code's
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      clientInfo: { name: 'suraes-vscode', version: '0.4.0' },
    });
    const caps = (init && init.agentCapabilities) || {};
    /** Whether a message may have images, and whether an old session can be opened again. */
    this.images = Boolean(caps.promptCapabilities && caps.promptCapabilities.image);
    this.canLoad = Boolean(caps.loadSession);
    await this.newSession();
    this.ready = true;
    this.emit('event', { type: 'ready', device: 'hermes', model: this.model, modelId: this.modelId });
  }

  async newSession() {
    const s = await this.request('session/new', { cwd: this.project, mcpServers: [] });
    this.sessionId = s.sessionId;
    this.setModel(s && s.configOptions);
    await this.applyEditPolicy();
    this.used = 0;
    this.size = 0;
  }

  /** Tells Hermes the edit approval policy of the session (Hermes asks by default). A
   *  Hermes that cannot set it goes on asking. */
  async applyEditPolicy() {
    if (!this.sessionId || !this.editPolicy) return;
    // a new session asks already
    if (this.editPolicy === 'ask' && !this.policySet) return;
    try {
      await this.request('session/set_config_option', { sessionId: this.sessionId, configId: 'edit_approval_policy', value: this.editPolicy });
      this.policySet = this.editPolicy !== 'ask';
    } catch {
      // (it asks before each edit)
    }
  }

  /** Takes the model Hermes answers with from its settings (`configOptions`, as Zed shows
   *  them): its name in Hermes's list ("hermes-combo", "OpenRouter · z-ai/glm-5.3"), and
   *  its id ("custom:9router:hermes-combo"). Says `model` when it changed. */
  setModel(options) {
    const o = Array.isArray(options) ? options.find((x) => x && x.id === 'model') : undefined;
    if (!o || typeof o.currentValue !== 'string' || !o.currentValue) return;
    const named = (o.options || []).find((x) => x && x.value === o.currentValue);
    const name = (named && named.name) || o.currentValue.split(':').pop();
    if (name === this.model && o.currentValue === this.modelId) return;
    this.model = name;
    this.modelId = o.currentValue;
    if (this.ready) this.emit('event', { type: 'model', name, id: o.currentValue });
  }

  /** Opens Hermes's session `id` again (a conversation of an earlier window): Hermes
   *  knows what was said. Its replay of the conversation is not drawn again. False when
   *  Hermes cannot (it does not keep sessions, or that one is gone): a new one is open. */
  async load(id) {
    if (!this.ready || !this.canLoad || !id) return false;
    this.stop();
    this.replaying = true;
    try {
      const s = await this.request('session/load', { sessionId: id, cwd: this.project, mcpServers: [] });
      this.sessionId = id;
      this.setModel(s && s.configOptions);
      await this.applyEditPolicy();
      this.used = 0;
      return true;
    } catch {
      await this.newSession().catch(() => {});
      return false;
    } finally {
      this.replaying = false;
    }
  }

  /** @param {string} method @param {object} params */
  request(method, params) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      if (!this.write({ jsonrpc: '2.0', id, method, params })) {
        reject(new Error('Hermes is not running'));
        return;
      }
      this.waiting.set(id, { resolve, reject });
    });
  }

  /** @param {object} message */
  write(message) {
    if (!this.child || !this.child.stdin.writable) return false;
    this.child.stdin.write(JSON.stringify(message) + '\n');
    return true;
  }

  /** @param {string} data */
  onData(data) {
    this.buffer += data;
    let i;
    while ((i = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, i).trim();
      this.buffer = this.buffer.slice(i + 1);
      if (!line) continue;
      let m;
      try {
        m = JSON.parse(line);
      } catch {
        this.stderr = (this.stderr + line + '\n').slice(-4000);
        continue;
      }
      if (m.method && m.id !== undefined) this.onRequest(m);
      else if (m.method) this.onNotification(m);
      else if (m.id !== undefined && this.waiting.has(m.id)) {
        const w = this.waiting.get(m.id);
        this.waiting.delete(m.id);
        if (m.error) w.reject(new Error(m.error.message || 'error'));
        else w.resolve(m.result || {});
      }
    }
  }

  /** A request of Hermes: a permission to ask the programmer; nothing else is offered. */
  onRequest(m) {
    if (m.method !== 'session/request_permission') {
      this.write({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `${m.method} is not offered` } });
      return;
    }
    const p = m.params || {};
    const call = p.toolCall || {};
    const options = p.options || [];
    const id = ++this.askIds;
    this.asks.set(id, { rpc: m.id, options });
    const diff = (call.content || []).find((c) => c.type === 'diff');
    if (diff) {
      this.emit('event', { type: 'edit', id, path: this.relative(diff.path), old: diff.oldText || '', new: diff.newText || '', whole: !diff.oldText });
    } else {
      this.emit('event', {
        type: 'permission',
        id,
        title: (call.title || 'Hermes asks for permission').replace(/^terminal: /, '$ ').replace(/^[a-z_]+: /, ''),
        text: textOf(call.content),
        options: options.map((o) => ({ id: o.optionId, name: o.name, kind: o.kind })),
      });
    }
  }

  /** @param {{method: string, params: any}} m */
  onNotification(m) {
    if (m.method !== 'session/update' || this.replaying) return;
    const u = (m.params && m.params.update) || {};
    switch (u.sessionUpdate) {
      case 'agent_message_chunk':
        if (u.content && u.content.type === 'text') this.emit('event', { type: 'piece', text: u.content.text });
        break;
      case 'agent_thought_chunk':
        if (u.content && u.content.type === 'text') this.emit('event', { type: 'thinking', text: u.content.text });
        break;
      case 'tool_call':
        this.emit('event', {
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
        if ((u.status === 'completed' || u.status === 'failed') && !/^(perm-check|edit-approval)/.test(u.toolCallId || '')) {
          this.emit('event', { type: 'result', name: 'hermes', id: u.toolCallId, text: textOf(u.content), failed: u.status === 'failed' });
        }
        break;
      case 'config_option_update':
        this.setModel(u.configOptions);
        break;
      case 'usage_update':
        if (typeof u.used === 'number') {
          this.used = u.used;
          this.size = u.size || this.size;
          this.emit('event', { type: 'usage', used: this.used, size: this.size });
        }
        break;
    }
  }

  /** `file` as a path in the project ("src/app.css"), as Hermes may name it in full. */
  relative(file) {
    if (file === '~' || file.startsWith('~/')) file = path.join(os.homedir(), file.slice(1));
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
  where(u) {
    // a search names a folder: only reading and editing name one file
    if (u.kind !== 'read' && u.kind !== 'edit') return {};
    const loc = Array.isArray(u.locations) && u.locations.length === 1 ? u.locations[0] : undefined;
    if (!loc || typeof loc.path !== 'string' || !loc.path) return {};
    const rel = this.relative(loc.path);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return {};
    return typeof loc.line === 'number' && loc.line > 0 ? { path: rel, line: loc.line } : { path: rel };
  }

  /** Sends a message, with images ({mime, data} in base64) when Hermes takes them; its
   *  answer comes as events, and `done` when Hermes ends its turn. */
  send(text, images) {
    if (!this.ready || this.busy || !this.sessionId) return false;
    const pictures = (images || []).filter((i) => i && i.mime && i.data);
    if (pictures.length > 0 && !this.images) return false;
    const prompt = pictures.map((i) => ({ type: 'image', mimeType: i.mime, data: i.data }));
    if (text || prompt.length === 0) prompt.push({ type: 'text', text: text || '' });
    this.busy = true;
    this.started = Date.now();
    this.request('session/prompt', { sessionId: this.sessionId, prompt }).then(
      (r) => {
        this.busy = false;
        this.emit('event', { type: 'done', seconds: (Date.now() - this.started) / 1000, used: this.used, size: this.size, stopped: r.stopReason === 'cancelled' });
      },
      (err) => {
        this.busy = false;
        this.emit('event', { type: 'error', message: err.message });
      },
    );
    return true;
  }

  /** Ends the turn: Hermes stops, and the questions it asked are withdrawn. */
  stop() {
    if (!this.sessionId) return false;
    for (const [id, a] of this.asks) {
      this.write({ jsonrpc: '2.0', id: a.rpc, result: { outcome: { outcome: 'cancelled' } } });
      this.asks.delete(id);
    }
    return this.write({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId: this.sessionId } });
  }

  /** Answers the permission request `id` with the option `optionId`. */
  permit(id, optionId) {
    const a = this.asks.get(id);
    if (!a || !a.options.some((o) => o.optionId === optionId)) return false;
    this.asks.delete(id);
    return this.write({ jsonrpc: '2.0', id: a.rpc, result: { outcome: { outcome: 'selected', optionId } } });
  }

  /** The option of request `id` of a kind (allow_once, reject_once): its id. */
  optionOf(id, kinds) {
    const a = this.asks.get(id);
    const o = a && kinds.map((k) => a.options.find((x) => x.kind === k)).find(Boolean);
    return o ? o.optionId : undefined;
  }

  /** Lets Hermes make the change `id`; Hermes writes it. */
  approve(id) {
    return this.permit(id, this.optionOf(id, ['allow_once', 'allow_always']));
  }

  /** Refuses the change `id`. (ACP has no reason to give with it.) */
  reject(id) {
    return this.permit(id, this.optionOf(id, ['reject_once', 'reject_always']));
  }

  /** A new conversation: a new session (Hermes keeps running). */
  reset() {
    if (!this.ready) return false;
    this.stop();
    this.newSession().catch((err) => this.emit('event', { type: 'error', message: err.message }));
    return true;
  }

  dispose() {
    const child = this.child;
    this.child = undefined;
    this.ready = false;
    if (child) {
      child.stdin.end();
      setTimeout(() => child.kill(), 2000).unref();
    }
  }
}

function lastLines(text) {
  return text.trim().split('\n').slice(-3).join('\n');
}

module.exports = { HermesProcess };
