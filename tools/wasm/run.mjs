#!/usr/bin/env node
// Runs a WebAssembly program built with `suraes build --target wasm32-wasi`
// in Node.js, with the real file system, standard streams, and environment:
//
//     node tools/wasm/run.mjs program.wasm [args…]
//
// Exits with the program's exit code.

import * as nodefs from 'node:fs';
import * as nodepath from 'node:path';
import { runWasi } from './host.mjs';

const ERRNO = { SUCCESS: 0, EXIST: 20, ISDIR: 31, NOENT: 44, NOTDIR: 54, NOTEMPTY: 55 };

/** The host file system with the interface of `MemFS`. */
class NodeFS {
  read(path) {
    try {
      return new Uint8Array(nodefs.readFileSync(path));
    } catch {
      return undefined;
    }
  }
  write(path, data) {
    nodefs.writeFileSync(path, data);
  }
  /** What is at `path`; with `follow` false, a symbolic link is told as one. */
  stat(path, follow = true) {
    try {
      const s = follow ? nodefs.statSync(path) : nodefs.lstatSync(path);
      return { dir: s.isDirectory(), link: s.isSymbolicLink(), size: s.size, changed: s.mtimeMs, dev: s.dev, ino: s.ino };
    } catch {
      return null;
    }
  }
  mkdir(path) {
    try {
      nodefs.mkdirSync(path);
      return ERRNO.SUCCESS;
    } catch (e) {
      return e.code === 'EEXIST' ? ERRNO.EXIST : e.code === 'ENOTDIR' ? ERRNO.NOTDIR : ERRNO.NOENT;
    }
  }
  unlink(path) {
    try {
      nodefs.unlinkSync(path);
      return ERRNO.SUCCESS;
    } catch (e) {
      return e.code === 'EISDIR' || e.code === 'EPERM' ? ERRNO.ISDIR : ERRNO.NOENT;
    }
  }
  rmdir(path) {
    try {
      nodefs.rmdirSync(path);
      return ERRNO.SUCCESS;
    } catch (e) {
      return e.code === 'ENOTEMPTY' ? ERRNO.NOTEMPTY : e.code === 'ENOTDIR' ? ERRNO.NOTDIR : ERRNO.NOENT;
    }
  }
  rename(from, to) {
    try {
      nodefs.renameSync(from, to);
      return ERRNO.SUCCESS;
    } catch (e) {
      return e.code === 'EISDIR' ? ERRNO.ISDIR : e.code === 'ENOTDIR' ? ERRNO.NOTDIR : ERRNO.NOENT;
    }
  }
  list(path) {
    try {
      return nodefs.readdirSync(path).sort();
    } catch {
      return [];
    }
  }
}

const [file, ...rest] = process.argv.slice(2);
if (!file) {
  process.stderr.write('usage: node tools/wasm/run.mjs program.wasm [args…]\n');
  process.exit(2);
}
const buf = Buffer.alloc(65536);
const code = await runWasi(nodefs.readFileSync(file), {
  args: [nodepath.basename(file), ...rest],
  env: process.env,
  fs: new NodeFS(),
  cwd: process.cwd(),
  trace: Boolean(process.env.SURAES_WASM_TRACE),
  stdout: (b) => nodefs.writeSync(1, b),
  stderr: (b) => nodefs.writeSync(2, b),
  stdin: () => {
    try {
      const n = nodefs.readSync(0, buf, 0, buf.length, null);
      return n > 0 ? new Uint8Array(buf.subarray(0, n)) : null;
    } catch {
      return null;
    }
  },
});
process.exit(code);
