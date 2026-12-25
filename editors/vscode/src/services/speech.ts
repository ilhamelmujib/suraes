// The microphone: `suraes transcribe --mic --live --json` records until it is told to
// stop (a newline on its stdin), saying the text so far about once a second, and the
// whole text when the model has read it all.

import {spawn} from 'node:child_process';
import type {ChildProcessWithoutNullStreams} from 'node:child_process';

export interface RecordingOptions {
  readonly suraes: string;
  /** The Whisper model file. */
  readonly model: string;
  /** `auto`, `en`, `id`, … */
  readonly language: string;
  /** Words the model should expect (names, terms). */
  readonly prompt?: string;
  /** What is said so far, while it records. */
  readonly onLive: (text: string) => void;
  /** The end: the text, and the error when the command failed (code not 0). */
  readonly onEnd: (text: string, error: string | undefined) => void;
}

/** A recording of the microphone. */
export class Recording {
  private readonly proc: ChildProcessWithoutNullStreams;
  private ended = false;

  constructor(o: RecordingOptions) {
    // --live: the text comes while it is spoken (a JSON line about once a second)
    const args = [
      'transcribe',
      '--mic',
      '--live',
      '--json',
      '--language',
      o.language,
      '--model',
      o.model,
    ];
    if (o.prompt) args.push('--prompt', o.prompt);
    const proc = spawn(o.suraes, args, {stdio: ['pipe', 'pipe', 'pipe']});
    this.proc = proc;
    let rest = '';
    let err = '';
    let text = '';
    const line = (l: string) => {
      let m: {live?: unknown; final?: unknown; text?: unknown};
      try {
        m = JSON.parse(l) as typeof m;
      } catch {
        // not a piece: a message of the command
        if (l.trim()) err += l + '\n';
        return;
      }
      if (typeof m.live === 'string') {
        text = m.live;
        if (!m.final && !this.ended) o.onLive(text);
      } else if (typeof m.text === 'string') {
        text = (text + ' ' + m.text).trim();
      }
    };
    proc.stdout.on('data', (d: Buffer) => {
      rest += String(d);
      const lines = rest.split('\n');
      rest = lines.pop() || '';
      lines.forEach(line);
    });
    proc.stderr.on('data', (d: Buffer) => (err += String(d)));
    proc.on('error', e => (err += e.message));
    proc.stdin.on('error', () => {});
    proc.on('close', code => {
      this.ended = true;
      if (rest) line(rest);
      const error =
        code !== 0
          ? (err.trim() || `exit code ${code}`).replace(
              /^suraes transcribe: /,
              '',
            )
          : undefined;
      o.onEnd(text.trim(), error);
    });
  }

  /** Stops recording: the text comes when the model has read what was recorded. */
  finish(): void {
    this.proc.stdin.write('\n');
  }

  /** Stops at once. */
  kill(): void {
    this.ended = true;
    this.proc.kill();
  }
}
