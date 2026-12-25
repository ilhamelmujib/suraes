// Code blocks' Run on the page: the playground's worker (website/play/worker.mjs)
// compiles the program with the WebAssembly build of suraes and runs it, in this
// browser. Stop ends the worker. The programs of the answers are checked (compiled,
// not run) in a worker of their own, kept for the next check. A program with a screen
// (it imports `pkg.ui`) opens in the playground itself, in a dialog over the chat, where
// it is seen on a phone, a tablet, and a desktop.

import type {HostMessage} from '../../chat-core/src/index.ts';

/** How long a program may run. */
const TIMEOUT_MS = 60000;
/** How long a check may take, the compiler's loading included. */
const CHECK_MS = 30000;

/** A program checked: whether it compiles, and the compiler's messages. */
export interface Checked {
  readonly ok: boolean;
  readonly output: string;
}

interface WorkerMessage {
  type: 'status' | 'stdout' | 'stderr' | 'done' | 'error';
  text?: string;
  code?: number;
}

/** Whether `code` draws a screen, as the playground tells it. */
export function hasScreen(code: string): boolean {
  return /^\s*import\s+pkg\.ui\b/m.test(code);
}

/** The address part that opens `code` in the playground (playground.mjs). */
export function playgroundHash(code: string): string {
  let bytes = '';
  for (const b of new TextEncoder().encode(code))
    bytes += String.fromCharCode(b);
  const text = btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_');
  return `#code=${text.replace(/=+$/, '')}`;
}

export class PageRuns {
  private readonly workerUrl: URL;
  private readonly post: (m: HostMessage) => void;
  private readonly runs = new Map<string, () => void>();
  private checker: Worker | undefined;
  private checks: Promise<unknown> = Promise.resolve();
  /** Shows a program in the playground until it is closed; returns what closes it. */
  private readonly showScreen: (hash: string, closed: () => void) => () => void;

  constructor(
    workerUrl: URL,
    post: (m: HostMessage) => void,
    showScreen: (hash: string, closed: () => void) => () => void,
  ) {
    this.workerUrl = workerUrl;
    this.post = post;
    this.showScreen = showScreen;
  }

  run(id: string, code: string): void {
    if (this.runs.has(id)) return;
    if (hasScreen(code)) {
      const close = this.showScreen(playgroundHash(code), () => {
        if (this.runs.delete(id)) this.post({type: 'runDone', id, code: 0});
      });
      this.runs.set(id, close);
      return;
    }
    const worker = new Worker(this.workerUrl, {type: 'module'});
    let timedOut = false;
    const finish = (r: {code: number | null; stopped?: boolean}) => {
      clearTimeout(timer);
      worker.terminate();
      if (!this.runs.delete(id)) return;
      this.post({
        type: 'runDone',
        id,
        code: r.code,
        timedOut,
        stopped: r.stopped,
      });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      finish({code: null});
    }, TIMEOUT_MS);
    worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      const m = e.data;
      if (m.type === 'stdout' || m.type === 'stderr') {
        if (m.text) this.post({type: 'runOutput', id, text: m.text});
      } else if (m.type === 'done') {
        finish({code: m.code ?? 0});
      } else if (m.type === 'error') {
        this.post({type: 'runOutput', id, text: `${m.text ?? 'error'}\n`});
        finish({code: 1});
      }
    };
    worker.onerror = e => {
      this.post({
        type: 'runOutput',
        id,
        text: `${e.message || 'the worker failed'}\n`,
      });
      finish({code: 1});
    };
    this.runs.set(id, () => finish({code: null, stopped: true}));
    worker.postMessage({source: code});
  }

  /** Checks `code` with the compiler, after the checks before it; null if the
   *  compiler could not tell (it did not load, or took too long). */
  check(code: string): Promise<Checked | null> {
    const next = this.checks.then(() => this.checkNow(code));
    this.checks = next.catch(() => null);
    return next;
  }

  private checkNow(code: string): Promise<Checked | null> {
    return new Promise(resolve => {
      const worker = (this.checker ??= new Worker(this.workerUrl, {
        type: 'module',
      }));
      let output = '';
      const end = (r: Checked | null) => {
        clearTimeout(timer);
        worker.onmessage = null;
        worker.onerror = null;
        if (r === null) {
          // a worker in trouble is not kept
          worker.terminate();
          this.checker = undefined;
        }
        resolve(r);
      };
      const timer = setTimeout(() => end(null), CHECK_MS);
      worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
        const m = e.data;
        if (m.type === 'stdout' || m.type === 'stderr') output += m.text ?? '';
        else if (m.type === 'done') end({ok: m.code === 0, output});
        else if (m.type === 'error') end(null);
      };
      worker.onerror = () => end(null);
      worker.postMessage({source: code, check: true});
    });
  }

  stop(id: string): void {
    this.runs.get(id)?.();
  }

  stopAll(): void {
    for (const stop of [...this.runs.values()]) stop();
  }
}
