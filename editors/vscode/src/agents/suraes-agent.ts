// The agent of `suraes chat --json` or `suraes agent`, which speak JSON lines. Requests
// go to its stdin ({"type": "send" | "stop" | "reset"}, and for the agent "approve" |
// "reject"); each line of its stdout is an event (ready, loading, thinking, piece, done,
// reset, error; the agent's tool, result, and edit).

import {spawn} from 'node:child_process';
import type {ChildProcessWithoutNullStreams} from 'node:child_process';
import type {
  AgentBackend,
  AgentCapabilities,
  AgentEvent,
  AgentExit,
  Choice,
  Disposable,
  Image,
  QuestionId,
} from '../../../chat-core/src/index.ts';
import {Listeners, keepTail} from './listeners.ts';

export class SuraesAgent implements AgentBackend {
  /** This model reads text only, and keeps no conversations of its own. */
  readonly capabilities: AgentCapabilities = {
    images: false,
    loadSession: false,
  };
  readonly sessionId = undefined;
  readonly command: string;
  readonly args: readonly string[];
  private readonly env: NodeJS.ProcessEnv;
  private readonly head: readonly string[];
  private child: ChildProcessWithoutNullStreams | undefined;
  private readonly events = new Listeners<AgentEvent>();
  private readonly exits = new Listeners<AgentExit>();
  ready = false;
  private busy = false;
  private buffer = '';
  /** Its stderr's last lines, and stdout lines that were not events. */
  stderr = '';

  /**
   * @param command the `suraes` command
   * @param args the arguments after `head`
   * @param head the command's first arguments: `chat --json` (default) or `agent`
   */
  constructor(
    command: string,
    args: readonly string[],
    env: NodeJS.ProcessEnv = process.env,
    head: readonly string[] = ['chat', '--json'],
  ) {
    this.command = command;
    this.args = args;
    this.env = env;
    this.head = head;
  }

  onEvent(listener: (e: AgentEvent) => void): Disposable {
    return this.events.add(listener);
  }

  onExit(listener: (x: AgentExit) => void): Disposable {
    return this.exits.add(listener);
  }

  start(): void {
    if (this.child) return;
    this.ready = false;
    this.busy = false;
    this.buffer = '';
    this.stderr = '';
    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn(this.command, [...this.head, ...this.args], {
        env: this.env,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      this.events.fire({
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
      this.stderr = keepTail(this.stderr + data);
    });
    child.on('error', (err: NodeJS.ErrnoException) => {
      const missing = err.code === 'ENOENT';
      this.events.fire({
        type: 'error',
        message: missing
          ? `\`${this.command}\` was not found: install suraes or set "suraes.path".`
          : err.message,
      });
    });
    child.on('exit', (code, signal) => {
      if (this.child !== child) return;
      this.child = undefined;
      this.ready = false;
      this.busy = false;
      this.exits.fire({code, signal, stderr: this.stderr.trim()});
    });
  }

  /** Reads the process's stdout: a line is an event. */
  onData(data: string): void {
    this.buffer += data;
    let i;
    while ((i = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, i).trim();
      this.buffer = this.buffer.slice(i + 1);
      if (!line) continue;
      let event: AgentEvent;
      try {
        event = JSON.parse(line) as AgentEvent;
      } catch {
        // not an event (a message of the compiler): kept with the errors
        this.stderr = keepTail(this.stderr + line + '\n');
        continue;
      }
      if (event.type === 'ready') this.ready = true;
      if (event.type === 'done' || event.type === 'error') this.busy = false;
      this.events.fire(event);
    }
  }

  private write(request: object): boolean {
    if (!this.child || !this.child.stdin.writable) return false;
    this.child.stdin.write(JSON.stringify(request) + '\n');
    return true;
  }

  /** Sends a message; its answer comes as events. (Images are not sent: see
   *  `capabilities`.) */
  send(text: string, _images: readonly Image[] = []): boolean {
    if (!this.ready || this.busy) return false;
    this.busy = this.write({type: 'send', text});
    return this.busy;
  }

  /** Lets the agent write the change `id` it asked for, or refuses it (the agent reads
   *  the reason). `suraes agent` asks no other questions. */
  answer(id: QuestionId, choice: Choice): boolean {
    switch (choice.kind) {
      case 'accept':
        return this.write({type: 'approve', id});
      case 'reject':
        return this.write({type: 'reject', id, reason: choice.reason || ''});
      case 'option':
        return false;
    }
  }

  /** Ends the answer being written after its current token. */
  stop(): boolean {
    return this.write({type: 'stop'});
  }

  /** Starts a new conversation (the model keeps its cache of the system message). */
  reset(): boolean {
    return this.write({type: 'reset'});
  }

  load(_sessionId: string): Promise<boolean> {
    return Promise.resolve(false);
  }

  /** `suraes agent` asks before each change. */
  autoEdits(_on: boolean): Promise<void> {
    return Promise.resolve();
  }

  dispose(): void {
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
