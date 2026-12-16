// Runs a suraes program from the chat: the code of a reply goes into a file in a new
// temporary folder and `suraes run` runs it, its output (errors included) sent as it
// comes. The code was written by a model, so on macOS it runs in the system sandbox
// (`--sandbox`): it may read and write only its own folder, with no network.

import {spawn} from 'node:child_process';
import type {ChildProcess} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** The most output kept of one run. */
const MAX_OUTPUT = 20000;

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;

export interface RunOptions {
  /** Run in the system sandbox (default: on macOS, where `suraes run --sandbox` works). */
  readonly sandbox?: boolean;
  /** Milliseconds until it is stopped (default 60 s). */
  readonly timeout?: number;
  /** Each piece of output. */
  readonly onOutput?: (text: string) => void;
}

export interface RunResult {
  readonly code: number | null;
  readonly signal: string | null;
  readonly timedOut: boolean;
  readonly stopped: boolean;
  readonly output: string;
}

/** A program that runs: its end, and how to stop it. */
export interface Run {
  readonly done: Promise<RunResult>;
  stop(): void;
}

/** Runs `code` with `suraes run`, in its temporary folder. */
export function runProgram(
  suraes: string,
  code: string,
  options: RunOptions = {},
): Run {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suraes-panel-'));
  const file = path.join(dir, 'main.sur');
  fs.writeFileSync(file, code.endsWith('\n') ? code : code + '\n');
  let output = '';
  let timedOut = false;
  let stopped = false;
  const add = (data: Buffer | string) => {
    const text = String(data).replace(ANSI, '').split(file).join('main.sur');
    if (output.length < MAX_OUTPUT) {
      const piece = text.slice(0, MAX_OUTPUT - output.length);
      output += piece;
      options.onOutput?.(piece);
      if (output.length >= MAX_OUTPUT) {
        options.onOutput?.('\n… (more output left out)\n');
      }
    }
  };
  let child: ChildProcess | undefined;
  const kill = () => {
    if (!child || child.exitCode !== null) return;
    try {
      if (process.platform !== 'win32') {
        if (child.pid) process.kill(-child.pid, 'SIGKILL');
      } else child.kill('SIGKILL');
    } catch {
      // already gone
    }
  };
  const done = new Promise<RunResult>(resolve => {
    const finish = (code: number | null, signal: NodeJS.Signals | null) => {
      clearTimeout(timer);
      fs.rm(dir, {recursive: true, force: true}, () => {});
      resolve({code, signal, timedOut, stopped, output});
    };
    const sandbox = options.sandbox ?? process.platform === 'darwin';
    const args = sandbox
      ? ['run', file, '--sandbox', '--allow', dir]
      : ['run', file];
    const proc = spawn(suraes, args, {
      cwd: dir,
      env: {...process.env, NO_COLOR: '1'},
      stdio: ['ignore', 'pipe', 'pipe'],
      // its own process group: stopping it stops the program `suraes run` starts too
      detached: process.platform !== 'win32',
    });
    child = proc;
    proc.stdout.on('data', add);
    proc.stderr.on('data', add);
    proc.on('error', (err: NodeJS.ErrnoException) => {
      add(
        err.code === 'ENOENT'
          ? `\`${suraes}\` was not found: install suraes or set "suraes.path".\n`
          : `${err.message}\n`,
      );
      finish(null, null);
    });
    proc.on('close', finish);
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, options.timeout || 60000);
  });
  return {
    done,
    stop: () => {
      stopped = true;
      kill();
    },
  };
}
