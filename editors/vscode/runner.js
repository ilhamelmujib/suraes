// Runs a suraes program from the chat panel: the code of a reply goes into a file in a
// new temporary folder and `suraes run` runs it, its output (errors included) sent as it
// comes. The code was written by a model, so on macOS it runs in the system sandbox
// (`--sandbox`): it may read and write only its own folder, with no network. No VS Code
// here, so that it can be tested with plain Node.

'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

/** The most output kept of one run. */
const MAX_OUTPUT = 20000;

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;

/**
 * Runs `code` with `suraes run`.
 *
 * @param {string} suraes the suraes command.
 * @param {string} code the program.
 * @param {{sandbox?: boolean, timeout?: number, onOutput?: (text: string) => void}} options
 *   `sandbox`: run in the system sandbox (default: on macOS, where `suraes run --sandbox`
 *   works); `timeout`: milliseconds until it is stopped (default 60 s); `onOutput`: each
 *   piece of output. The program runs in its temporary folder.
 * @returns {{done: Promise<{code: number|null, signal: string|null, timedOut: boolean, stopped: boolean, output: string}>, stop: () => void}}
 */
function runProgram(suraes, code, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suraes-panel-'));
  const file = path.join(dir, 'main.sur');
  fs.writeFileSync(file, code.endsWith('\n') ? code : code + '\n');
  let output = '';
  let timedOut = false;
  let stopped = false;
  /** @param {Buffer | string} data */
  const add = (data) => {
    const text = String(data).replace(ANSI, '').split(file).join('main.sur');
    if (output.length < MAX_OUTPUT) {
      const piece = text.slice(0, MAX_OUTPUT - output.length);
      output += piece;
      options.onOutput?.(piece);
      if (output.length >= MAX_OUTPUT) options.onOutput?.('\n… (more output left out)\n');
    }
  };
  /** @type {import('child_process').ChildProcess | undefined} */
  let child;
  const kill = () => {
    if (!child || child.exitCode !== null) return;
    try {
      if (process.platform !== 'win32') {
        if (child.pid) process.kill(-child.pid, 'SIGKILL');
      }
      else child.kill('SIGKILL');
    } catch {
      // already gone
    }
  };
  const done = new Promise((resolve) => {
    /** @param {number | null} code @param {NodeJS.Signals | null} signal */
    const finish = (code, signal) => {
      clearTimeout(timer);
      fs.rm(dir, { recursive: true, force: true }, () => {});
      resolve({ code, signal, timedOut, stopped, output });
    };
    const sandbox = options.sandbox ?? process.platform === 'darwin';
    const args = sandbox ? ['run', file, '--sandbox', '--allow', dir] : ['run', file];
    const proc = spawn(suraes, args, {
      cwd: dir,
      env: { ...process.env, NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      // its own process group: stopping it stops the program `suraes run` starts too
      detached: process.platform !== 'win32',
    });
    child = proc;
    proc.stdout.on('data', add);
    proc.stderr.on('data', add);
    proc.on('error', (/** @type {NodeJS.ErrnoException} */ err) => {
      add(err.code === 'ENOENT' ? `\`${suraes}\` was not found: install suraes or set "suraes.path".\n` : `${err.message}\n`);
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

module.exports = { runProgram };
