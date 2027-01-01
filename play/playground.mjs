// The playground's logic, without the user interface: compiling a program
// with the WebAssembly build of `suraes` and running the result. It runs in
// a browser worker (worker.mjs) and in Node.js (tests).

import { MemFS, runWasi } from './host.mjs';

/** The most output a program may write before it is stopped, in bytes. */
export const MAX_OUTPUT = 1 << 20;

/**
 * Thrown from an output callback when a program writes more than `MAX_OUTPUT`;
 * the host stops the program and reports `error: the program stopped: …`.
 */
export class OutputLimit extends Error {
  constructor() {
    super(`the program wrote more than ${MAX_OUTPUT >> 20} MB of output`);
  }
}

/**
 * Encodes source code for a URL fragment: UTF-8, then base64url without padding.
 *
 * @param {string} text the source code.
 * @returns {string} the encoded text.
 */
export function encodeSource(text) {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Decodes the result of `encodeSource`.
 *
 * @param {string} code the encoded text.
 * @returns {string|null} the source code, or `null` if `code` is not valid.
 */
export function decodeSource(code) {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** Wraps an output callback so that it stops the program after `MAX_OUTPUT` bytes. */
function limited(write) {
  let total = 0;
  return (bytes) => {
    total += bytes.length;
    if (total > MAX_OUTPUT) throw new OutputLimit();
    write(bytes);
  };
}

/** Whether a program draws a screen: it imports the `ui` package. */
export function usesUi(source) {
  return /^\s*import\s+pkg\.ui\b/m.test(source);
}

/** The files a program is compiled from: `kit` is the playground's `ui` package, or null. */
function project(source, kit) {
  const files = { '/play/main.sur': source };
  if (kit) {
    files['/play/suraes.toml'] = '[package]\nname = "play"\nversion = "0.1.0"\n\n[dependencies]\nui = { path = "../ui" }\n';
    for (const [path, text] of Object.entries(kit)) files[`/ui/${path}`] = text;
  }
  return new MemFS(files);
}

/**
 * Compiles a program to WebAssembly.
 *
 * @param {WebAssembly.Module} compiler the compiled `suraes.wasm`.
 * @param {string} source the program, a single file `main.sur`.
 * @param {(bytes: Uint8Array) => void} stderr receives the compiler's messages.
 * @param {Object<string, string>|null} kit the files of the `ui` package (tools/playui), for
 *   a program that uses it.
 * @returns {Promise<Uint8Array|null>} the program, or `null` if it has errors.
 */
export async function compile(compiler, source, stderr, kit = null) {
  const fs = project(source, kit);
  const code = await runWasi(compiler, {
    args: ['suraes', 'build', 'main.sur', '--target', 'wasm32-wasi', '-o', 'main.wasm'],
    fs,
    cwd: '/play',
    stdout: limited(stderr),
    stderr: limited(stderr),
  });
  return code === 0 ? fs.read('/play/main.wasm') ?? null : null;
}

/**
 * Checks a program without building it (`suraes check`): its errors, quickly.
 *
 * @param {WebAssembly.Module} compiler the compiled `suraes.wasm`.
 * @param {string} source the program, a single file `main.sur`.
 * @param {(bytes: Uint8Array) => void} out receives the compiler's messages.
 * @param {Object<string, string>|null} kit as for `compile`.
 * @returns {Promise<boolean>} whether the program has no errors.
 */
export async function check(compiler, source, out, kit = null) {
  const fs = project(source, kit);
  const code = await runWasi(compiler, {
    args: ['suraes', 'check', 'main.sur'],
    fs,
    cwd: '/play',
    stdout: limited(out),
    stderr: limited(out),
  });
  return code === 0;
}

/**
 * Runs a compiled program.
 *
 * @param {BufferSource|WebAssembly.Module} program the program from `compile`.
 * @param {(bytes: Uint8Array) => void} stdout receives the standard output.
 * @param {(bytes: Uint8Array) => void} stderr receives the standard error.
 * @param {Object<string, string|Uint8Array>} files what the program finds in its folder, by name.
 * @returns {Promise<number>} the exit code (134 if the program was stopped).
 */
export async function run(program, stdout, stderr, files = {}) {
  const out = limited(stdout);
  const err = limited(stderr);
  const fs = new MemFS(Object.fromEntries(Object.entries(files).map(([name, data]) => [`/${name}`, data])));
  return runWasi(program, { args: ['main'], fs, cwd: '/', stdout: out, stderr: err });
}

/** The file a program with a screen writes its trees to. */
const FRAME = '/ui/frame';

/** A file system that hands on each tree a program writes. */
class ScreenFS extends MemFS {
  constructor(frame) {
    super({ '/ui/.keep': '' });
    this.frame = frame;
  }
  write(path, data) {
    super.write(path, data);
    // a tree is one line; a part of one has no end yet
    if (path === FRAME && data.length && data[data.length - 1] === 10) this.frame?.(new TextDecoder().decode(data));
  }
}

/** Whether this browser can run a program that waits for taps. */
export const canWait = typeof WebAssembly.promising === 'function' && typeof WebAssembly.Suspending === 'function';

/**
 * Runs a compiled program with a screen until its input ends.
 *
 * @param {BufferSource|WebAssembly.Module} program the program from `compile`.
 * @param {object} io `stdout` and `stderr` (as for `run`), `frame` (receives each tree, as
 *   JSON), `next` (a promise of the next event as a line, or `null` to end), and `screen`
 *   (`width height dark`, dark being 1 or 0).
 * @returns {Promise<number>} the exit code.
 */
export async function runScreen(program, { stdout, stderr, frame, next, screen }) {
  const enc = new TextEncoder();
  return runWasi(program, {
    args: ['main'], fs: new ScreenFS(frame), cwd: '/', env: { UI_SCREEN: screen }, waits: true,
    stdout: limited(stdout), stderr: limited(stderr),
    stdin: async () => { const line = await next(); return line === null ? null : enc.encode(`${line}\n`); },
  });
}
