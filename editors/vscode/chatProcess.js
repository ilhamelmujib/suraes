// The process behind the chat panel: `suraes chat --json` or `suraes agent`, which speak
// JSON lines. Requests go to its stdin ({"type": "send" | "stop" | "reset"}, and for the
// agent "approve" | "reject"); each line of its stdout is an event (ready, loading,
// thinking, piece, done, reset, error; the agent's tool, result, and edit). No VS Code
// API here, so that the tests can run it with plain Node.

'use strict';

const { spawn } = require('child_process');
const { EventEmitter } = require('events');

class ChatProcess extends EventEmitter {
  /**
   * @param {string} command the `suraes` command
   * @param {string[]} args the arguments after `chat --json`
   * @param {NodeJS.ProcessEnv} [env]
   * @param {string[]} [head] the command's first arguments: `chat --json` (default) or `agent`
   */
  constructor(command, args, env, head) {
    super();
    this.command = command;
    this.args = args;
    this.env = env || process.env;
    this.head = head || ['chat', '--json'];
    /** @type {import('child_process').ChildProcessWithoutNullStreams | undefined} */
    this.child = undefined;
    /** This model reads text only. */
    this.images = false;
    this.ready = false;
    this.busy = false;
    this.buffer = '';
    this.stderr = '';
  }

  start() {
    if (this.child) return;
    this.ready = false;
    this.busy = false;
    this.buffer = '';
    this.stderr = '';
    let child;
    try {
      child = spawn(this.command, [...this.head, ...this.args], { env: this.env, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (err) {
      this.emit('event', { type: 'error', message: `cannot start ${this.command}: ${err.message}` });
      return;
    }
    this.child = child;
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (data) => this.onData(data));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (data) => {
      this.stderr = (this.stderr + data).slice(-4000);
    });
    child.on('error', (/** @type {NodeJS.ErrnoException} */ err) => {
      const missing = err.code === 'ENOENT';
      this.emit('event', {
        type: 'error',
        message: missing ? `\`${this.command}\` was not found: install suraes or set "suraes.path".` : err.message,
      });
    });
    child.on('exit', (code, signal) => {
      if (this.child !== child) return;
      this.child = undefined;
      this.ready = false;
      this.busy = false;
      this.emit('exit', { code, signal, stderr: this.stderr.trim() });
    });
  }

  /** @param {string} data */
  onData(data) {
    this.buffer += data;
    let i;
    while ((i = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, i).trim();
      this.buffer = this.buffer.slice(i + 1);
      if (!line) continue;
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        // not an event (a message of the compiler): kept with the errors
        this.stderr = (this.stderr + line + '\n').slice(-4000);
        continue;
      }
      if (event.type === 'ready') this.ready = true;
      if (event.type === 'done' || event.type === 'error') this.busy = false;
      this.emit('event', event);
    }
  }

  /** @param {object} request */
  write(request) {
    if (!this.child || !this.child.stdin.writable) return false;
    this.child.stdin.write(JSON.stringify(request) + '\n');
    return true;
  }

  /** Sends a message; its answer comes as events. (Images are not sent: see `images`.)
   *  @param {string} text @param {readonly unknown[]} [_images] */
  send(text, _images) {
    if (!this.ready || this.busy) return false;
    this.busy = this.write({ type: 'send', text });
    return this.busy;
  }

  /** Ends the answer being written after its current token. */
  stop() {
    return this.write({ type: 'stop' });
  }

  /** Lets the agent write the change `id` it asked for.
   *  @param {import('../chat-core/src/index.ts').QuestionId} id */
  approve(id) {
    return this.write({ type: 'approve', id });
  }

  /** Refuses the change `id`; the agent reads the reason.
   *  @param {import('../chat-core/src/index.ts').QuestionId} id @param {string} [reason] */
  reject(id, reason) {
    return this.write({ type: 'reject', id, reason: reason || '' });
  }

  /** Starts a new conversation (the model keeps its cache of the system message). */
  reset() {
    return this.write({ type: 'reset' });
  }

  dispose() {
    const child = this.child;
    this.child = undefined;
    this.ready = false;
    if (child) {
      child.stdin.end();
      // the model's memory goes back to the system at once
      setTimeout(() => child.kill(), 2000).unref();
    }
  }
}

module.exports = { ChatProcess };
