// Programs started with a code block's Run button: `suraes run` (in the sandbox on
// macOS), their output to the view as it comes.

import type {HostMessage} from '../../../chat-core/src/index.ts';
import {runProgram} from '../services/runner.ts';
import type {Run} from '../services/runner.ts';

export class CodeRuns {
  private readonly post: (m: HostMessage) => void;
  /** The runs, by the view's id of the block. */
  private readonly runs = new Map<string, Run>();

  constructor(post: (m: HostMessage) => void) {
    this.post = post;
  }

  run(id: string, code: string, suraes: string): void {
    if (this.runs.has(id)) return;
    const r = runProgram(suraes, code, {
      onOutput: text => this.post({type: 'runOutput', id, text}),
    });
    this.runs.set(id, r);
    void r.done.then(res => {
      this.runs.delete(id);
      this.post({
        type: 'runDone',
        id,
        code: res.code,
        signal: res.signal,
        timedOut: res.timedOut,
        stopped: res.stopped,
      });
    });
  }

  stop(id: string): void {
    this.runs.get(id)?.stop();
  }

  stopAll(): void {
    for (const r of this.runs.values()) r.stop();
  }
}
