// Code blocks' Run on the page: the playground's worker (website/play/worker.mjs)
// compiles the program with the WebAssembly build of suraes and runs it, in this
// browser. Stop ends the worker.

import type {HostMessage} from '../../chat-core/src/index.ts';

/** How long a program may run. */
const TIMEOUT_MS = 60000;

interface WorkerMessage {
  type: 'status' | 'stdout' | 'stderr' | 'done' | 'error';
  text?: string;
  code?: number;
}

export class PageRuns {
  private readonly workerUrl: URL;
  private readonly post: (m: HostMessage) => void;
  private readonly runs = new Map<string, () => void>();

  constructor(workerUrl: URL, post: (m: HostMessage) => void) {
    this.workerUrl = workerUrl;
    this.post = post;
  }

  run(id: string, code: string): void {
    if (this.runs.has(id)) return;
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

  stop(id: string): void {
    this.runs.get(id)?.();
  }

  stopAll(): void {
    for (const stop of [...this.runs.values()]) stop();
  }
}
