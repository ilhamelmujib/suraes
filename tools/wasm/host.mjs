// A WebAssembly host for programs built with `suraes build --target wasm32-wasi`.
//
// It implements the part of WASI preview 1 that the Suraes runtime uses
// (runtime/wasi.sur) and the `env` imports: math functions and float
// formatting. The same module runs in browsers and in Node.js; the file
// system is pluggable (`MemFS` in memory, or `NodeFS` from ./node-fs.mjs).
//
// File descriptors 0–2 are stdin, stdout, and stderr; 3 is the working
// directory and 4 is `/` (the preopened directories the runtime expects).

const ERRNO = { SUCCESS: 0, ACCES: 2, BADF: 8, EXIST: 20, INVAL: 28, ISDIR: 31, NOENT: 44, NOSYS: 52, NOTDIR: 54, NOTEMPTY: 55 };

/** Thrown by `proc_exit`: the program ended with `code`. */
export class Exit extends Error {
  constructor(code) {
    super(`exit ${code}`);
    this.code = code;
  }
}

/** An in-memory file system: paths are absolute, without a trailing `/`. */
export class MemFS {
  constructor(files = {}) {
    this.files = new Map();
    this.dirs = new Set(['/']);
    // when each file was written (milliseconds)
    this.times = new Map();
    for (const [path, data] of Object.entries(files)) this.write(path, data);
  }
  static parent(path) {
    const i = path.lastIndexOf('/');
    return i <= 0 ? '/' : path.slice(0, i);
  }
  write(path, data) {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    for (let d = MemFS.parent(path); d !== '/'; d = MemFS.parent(d)) this.dirs.add(d);
    this.files.set(path, bytes);
    this.times.set(path, Date.now());
  }
  read(path) {
    return this.files.get(path);
  }
  stat(path) {
    if (this.dirs.has(path)) return { dir: true, size: 0 };
    const f = this.files.get(path);
    return f ? { dir: false, size: f.length, changed: this.times.get(path) } : null;
  }
  mkdir(path) {
    if (this.dirs.has(path) || this.files.has(path)) return ERRNO.EXIST;
    if (this.files.has(MemFS.parent(path))) return ERRNO.NOTDIR;
    if (!this.dirs.has(MemFS.parent(path))) return ERRNO.NOENT;
    this.dirs.add(path);
    return ERRNO.SUCCESS;
  }
  unlink(path) {
    if (this.dirs.has(path)) return ERRNO.ISDIR;
    this.times.delete(path);
    return this.files.delete(path) ? ERRNO.SUCCESS : ERRNO.NOENT;
  }
  rmdir(path) {
    if (!this.dirs.has(path)) return this.files.has(path) ? ERRNO.NOTDIR : ERRNO.NOENT;
    if (this.list(path).length) return ERRNO.NOTEMPTY;
    this.dirs.delete(path);
    return ERRNO.SUCCESS;
  }
  rename(from, to) {
    if (this.dirs.has(from)) {
      if (this.files.has(to)) return ERRNO.NOTDIR;
      for (const d of [...this.dirs]) {
        if (d === from || d.startsWith(from + '/')) {
          this.dirs.delete(d);
          this.dirs.add(to + d.slice(from.length));
        }
      }
      for (const [p, data] of [...this.files]) {
        if (p.startsWith(from + '/')) {
          this.files.delete(p);
          this.files.set(to + p.slice(from.length), data);
          this.times.set(to + p.slice(from.length), this.times.get(p));
          this.times.delete(p);
        }
      }
      return ERRNO.SUCCESS;
    }
    const data = this.files.get(from);
    if (!data) return ERRNO.NOENT;
    if (this.dirs.has(to)) return ERRNO.ISDIR;
    if (!this.dirs.has(MemFS.parent(to))) return ERRNO.NOENT;
    this.files.delete(from);
    this.files.set(to, data);
    this.times.set(to, this.times.get(from));
    this.times.delete(from);
    return ERRNO.SUCCESS;
  }
  list(path) {
    const prefix = path === '/' ? '/' : path + '/';
    const names = new Set();
    for (const p of [...this.files.keys(), ...this.dirs]) {
      if (p !== path && p.startsWith(prefix)) names.add(p.slice(prefix.length).split('/')[0]);
    }
    return [...names].sort();
  }
}

/** Joins a directory and a relative path, resolving `.` and `..`. */
function resolve(dir, rel) {
  const parts = (dir === '/' ? [] : dir.split('/').filter(Boolean));
  for (const p of rel.split('/')) {
    if (p === '' || p === '.') continue;
    if (p === '..') parts.pop();
    else parts.push(p);
  }
  return '/' + parts.join('/');
}

/** The exact decimal value of a finite double: `{ neg, digits, scale }` with
 * `|v| = digits / 10^scale` (digits a BigInt). */
function exactDecimal(v) {
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, v);
  const bits = dv.getBigUint64(0);
  const neg = (bits >> 63n) === 1n;
  const exp = Number((bits >> 52n) & 0x7ffn);
  let mant = bits & ((1n << 52n) - 1n);
  let e2;
  if (exp === 0) {
    e2 = -1074;
  } else {
    mant |= 1n << 52n;
    e2 = exp - 1075;
  }
  if (e2 >= 0) return { neg, digits: mant << BigInt(e2), scale: 0 };
  // m / 2^k = m * 5^k / 10^k
  return { neg, digits: mant * 5n ** BigInt(-e2), scale: -e2 };
}

/** `q` rounded after dropping its last `drop` decimal digits, ties to even. */
function roundDigits(q, drop) {
  if (drop <= 0) return q * 10n ** BigInt(-drop);
  const p = 10n ** BigInt(drop);
  let r = q / p;
  const rest = q % p;
  const half = p / 2n;
  if (rest > half || (rest === half && r % 2n === 1n)) r += 1n;
  return r;
}

/** Formats like C `%.*e` (mode 0) or `%.*f` (mode 1), with exact rounding. */
function formatFloat(mode, prec, v) {
  if (Number.isNaN(v)) return 'nan';
  if (!Number.isFinite(v)) return v < 0 ? '-inf' : 'inf';
  const { neg, digits, scale } = exactDecimal(v);
  const sign = neg ? '-' : '';
  if (mode === 1) {
    const q = roundDigits(digits, scale - prec).toString().padStart(prec + 1, '0');
    const int = q.slice(0, q.length - prec);
    return prec > 0 ? `${sign}${int}.${q.slice(q.length - prec)}` : `${sign}${int}`;
  }
  if (digits === 0n) return `${sign}${prec > 0 ? '0.' + '0'.repeat(prec) : '0'}e+00`;
  const s = digits.toString();
  let exp10 = s.length - 1 - scale;
  let q = roundDigits(digits, s.length - (prec + 1)).toString();
  if (q.length > prec + 1) {
    // rounding carried into a new digit (9.99 → 10.0)
    q = q.slice(0, prec + 1);
    exp10 += 1;
  }
  const mant = prec > 0 ? `${q[0]}.${q.slice(1)}` : q;
  return `${sign}${mant}e${exp10 < 0 ? '-' : '+'}${String(Math.abs(exp10)).padStart(2, '0')}`;
}

/**
 * Runs a WebAssembly program.
 *
 * @param {BufferSource|WebAssembly.Module} wasm the module.
 * @param {object} opts `args` (including the program name), `env` (an object),
 *   `fs` (a file system, default an empty `MemFS`), `cwd` (default `/`),
 *   `stdout`/`stderr` (callbacks receiving `Uint8Array`s), and `stdin`
 *   (a function returning the next `Uint8Array`, or `null` at the end; with `waits` it
 *   may return a promise of it, and the program waits on its stack, which needs JavaScript
 *   Promise Integration).
 * @returns {Promise<number>} the exit code.
 */
export async function runWasi(wasm, opts = {}) {
  const fs = opts.fs ?? new MemFS();
  const cwd = opts.cwd ?? '/';
  const args = opts.args ?? ['program'];
  const env = Object.entries(opts.env ?? {}).map(([k, v]) => `${k}=${v}`);
  const out = { 1: opts.stdout ?? (() => {}), 2: opts.stderr ?? (() => {}) };
  const stdin = opts.stdin ?? (() => null);
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let memory = null;
  const u8 = () => new Uint8Array(memory.buffer);
  const view = () => new DataView(memory.buffer);
  const str = (p, n) => dec.decode(u8().subarray(p, p + n));
  // open files: fd → { path, dir, pos }
  const fds = new Map([[3, { path: cwd, dir: true }], [4, { path: '/', dir: true }]]);
  let nextFd = 5;
  let pendingIn = null;

  const putStrings = (list, ptrs, buf) => {
    let p = buf;
    list.forEach((s, i) => {
      view().setUint32(ptrs + 4 * i, p, true);
      const b = enc.encode(s + '\0');
      u8().set(b, p);
      p += b.length;
    });
    return ERRNO.SUCCESS;
  };
  const sizes = (list, count, size) => {
    view().setUint32(count, list.length, true);
    view().setUint32(size, list.reduce((n, s) => n + enc.encode(s).length + 1, 0), true);
    return ERRNO.SUCCESS;
  };
  const pathOf = (dirfd, p, n) => {
    const d = fds.get(dirfd);
    return d && d.dir ? resolve(d.path, str(p, n)) : null;
  };

  const wasi = {
    args_sizes_get: (c, s) => sizes(args, c, s),
    args_get: (ptrs, buf) => putStrings(args, ptrs, buf),
    environ_sizes_get: (c, s) => sizes(env, c, s),
    environ_get: (ptrs, buf) => putStrings(env, ptrs, buf),
    proc_exit: (code) => { const e = new Exit(code); end(e); throw e; },
    clock_time_get: (id, _precision, outp) => {
      const ns = id === 0 ? BigInt(Date.now()) * 1000000n
        : BigInt(Math.round((globalThis.performance?.now() ?? Date.now()) * 1e6));
      view().setBigUint64(outp, ns, true);
      return ERRNO.SUCCESS;
    },
    fd_write: (fd, iovs, n, written) => {
      let total = 0;
      for (let i = 0; i < n; i++) {
        const p = view().getUint32(iovs + 8 * i, true);
        const len = view().getUint32(iovs + 8 * i + 4, true);
        const bytes = u8().slice(p, p + len);
        if (out[fd]) out[fd](bytes);
        else {
          const f = fds.get(fd);
          if (!f || f.dir) return ERRNO.BADF;
          const old = fs.read(f.path) ?? new Uint8Array();
          const next = new Uint8Array(Math.max(old.length, f.pos + len));
          next.set(old);
          next.set(bytes, f.pos);
          fs.write(f.path, next);
          f.pos += len;
        }
        total += len;
      }
      view().setUint32(written, total, true);
      return ERRNO.SUCCESS;
    },
    fd_read: (fd, iovs, n, nread) => {
      let total = 0;
      for (let i = 0; i < n; i++) {
        const p = view().getUint32(iovs + 8 * i, true);
        const len = view().getUint32(iovs + 8 * i + 4, true);
        let chunk;
        if (fd === 0) {
          if (!pendingIn || pendingIn.length === 0) pendingIn = stdin();
          if (!pendingIn) break;
          chunk = pendingIn.subarray(0, len);
          pendingIn = pendingIn.subarray(chunk.length);
        } else {
          const f = fds.get(fd);
          if (!f || f.dir) return ERRNO.BADF;
          const data = fs.read(f.path) ?? new Uint8Array();
          chunk = data.subarray(f.pos, f.pos + len);
          f.pos += chunk.length;
        }
        u8().set(chunk, p);
        total += chunk.length;
        if (chunk.length < len) break;
      }
      view().setUint32(nread, total, true);
      return ERRNO.SUCCESS;
    },
    fd_close: (fd) => (fds.delete(fd) ? ERRNO.SUCCESS : ERRNO.BADF),
    path_open: (dirfd, _dirflags, p, n, oflags, _rights, _inherit, fdflags, fdOut) => {
      const path = pathOf(dirfd, p, n);
      if (!path) return ERRNO.BADF;
      const st = fs.stat(path);
      const creat = oflags & 1, directory = oflags & 2, excl = oflags & 4, trunc = oflags & 8;
      if (st && creat && excl) return ERRNO.EXIST;
      if (!st && !creat) return ERRNO.NOENT;
      if (directory && st && !st.dir) return ERRNO.NOTDIR;
      if (!st) {
        const parent = fs.stat(MemFS.parent(path));
        if (!parent) return ERRNO.NOENT;
        if (!parent.dir) return ERRNO.NOTDIR;
        fs.write(path, new Uint8Array());
      } else if (trunc && !st.dir) {
        fs.write(path, new Uint8Array());
      }
      const fd = nextFd++;
      const size = fs.stat(path).size;
      fds.set(fd, { path, dir: fs.stat(path).dir, pos: fdflags & 1 ? size : 0 });
      view().setUint32(fdOut, fd, true);
      return ERRNO.SUCCESS;
    },
    path_create_directory: (dirfd, p, n) => {
      const path = pathOf(dirfd, p, n);
      return path ? fs.mkdir(path) : ERRNO.BADF;
    },
    random_get: (p, n) => {
      globalThis.crypto.getRandomValues(u8().subarray(p, p + n));
      return ERRNO.SUCCESS;
    },
    fd_seek: (fd, offset, whence, out) => {
      const f = fds.get(fd);
      if (!f || f.dir) return ERRNO.BADF;
      const size = (fs.read(f.path) ?? new Uint8Array()).length;
      const base = whence === 0 ? 0 : whence === 1 ? f.pos : size;
      const at = base + Number(offset);
      if (at < 0) return ERRNO.INVAL;
      f.pos = at;
      view().setBigUint64(out, BigInt(at), true);
      return ERRNO.SUCCESS;
    },
    fd_filestat_set_size: (fd, size) => {
      const f = fds.get(fd);
      if (!f || f.dir) return ERRNO.BADF;
      const old = fs.read(f.path) ?? new Uint8Array();
      const next = new Uint8Array(Number(size));
      next.set(old.subarray(0, Math.min(old.length, next.length)));
      fs.write(f.path, next);
      return ERRNO.SUCCESS;
    },
    fd_sync: (fd) => (fds.has(fd) ? ERRNO.SUCCESS : ERRNO.BADF),
    path_rename: (dirfd, p, n, toDirfd, q, m) => {
      const from = pathOf(dirfd, p, n);
      const to = pathOf(toDirfd, q, m);
      return from && to ? fs.rename(from, to) : ERRNO.BADF;
    },
    path_unlink_file: (dirfd, p, n) => {
      const path = pathOf(dirfd, p, n);
      return path ? fs.unlink(path) : ERRNO.BADF;
    },
    path_remove_directory: (dirfd, p, n) => {
      const path = pathOf(dirfd, p, n);
      return path ? fs.rmdir(path) : ERRNO.BADF;
    },
    path_filestat_get: (dirfd, flags, p, n, buf) => {
      const path = pathOf(dirfd, p, n);
      const st = path && fs.stat(path, (flags & 1) !== 0);
      if (!st) return ERRNO.NOENT;
      u8().fill(0, buf, buf + 64);
      view().setBigUint64(buf, BigInt(st.dev ?? 0), true);
      view().setBigUint64(buf + 8, BigInt(st.ino ?? 0), true);
      view().setUint8(buf + 16, st.link ? 7 : st.dir ? 3 : 4);
      view().setBigUint64(buf + 32, BigInt(st.size), true);
      view().setBigUint64(buf + 48, BigInt(Math.round((st.changed ?? 0) * 1e6)), true);
      return ERRNO.SUCCESS;
    },
    fd_readdir: (fd, buf, len, cookie, used) => {
      const f = fds.get(fd);
      if (!f || !f.dir) return ERRNO.BADF;
      const names = fs.list(f.path);
      let p = 0;
      for (let i = Number(cookie); i < names.length && p < len; i++) {
        const name = enc.encode(names[i]);
        const entry = new Uint8Array(24 + name.length);
        const dv = new DataView(entry.buffer);
        dv.setBigUint64(0, BigInt(i + 1), true);
        dv.setUint32(16, name.length, true);
        const st = fs.stat(resolve(f.path, names[i]), false);
        dv.setUint8(20, st?.link ? 7 : st?.dir ? 3 : 4);
        entry.set(name, 24);
        const n = Math.min(entry.length, len - p);
        u8().set(entry.subarray(0, n), buf + p);
        p += n;
      }
      view().setUint32(used, p, true);
      return ERRNO.SUCCESS;
    },
  };

  // Tasks (docs/web-host.md): each runs on a stack of its own, which JavaScript Promise Integration
  // leaves at a wait and comes back to. Without it, tasks run one after the other.
  const jspi = typeof WebAssembly.promising === 'function' && typeof WebAssembly.Suspending === 'function';
  let runTask;
  let inTask = false; // whether a task ended the program with an error
  let ended = null; // what ended the program: nothing runs any more
  let fail;
  const failed = new Promise((_, no) => { fail = no; });
  failed.catch(() => {});
  const end = (e) => { if (!ended) { ended = e; fail(e); } };
  const waits = new Map(); // stack → what ends its wait
  let turn = performance.now(); // when timers and events last had a chance
  const later = (f, ms) => setTimeout(() => { turn = performance.now(); f(); }, ms);
  const wait = (s, ms) => new Promise((ok) => {
    let timer;
    const go = () => { if (!ended) ok(0); };
    waits.set(s, () => {
      waits.delete(s);
      clearTimeout(timer);
      // tasks that wake each other all the time must not keep timers from running
      if (performance.now() - turn > 10) later(go, 0); else go();
    });
    if (ms >= 0) timer = later(() => { waits.delete(s); go(); }, Math.min(ms, 2 ** 31 - 1));
  });

  const envImports = {
    // (the task starts when the caller's stack has been left: V8 keeps a piece of its own stack for
    // every one started from a call that has not returned)
    task_start: jspi
      ? new WebAssembly.Suspending(async (s) => {
        if (s === 0) return 1;
        await null;
        if (ended) return new Promise(() => {});
        runTask(BigInt(s >>> 0)).catch((e) => { inTask = !ended; end(e); });
        return ended ? new Promise(() => {}) : 1;
      })
      : () => 0,
    task_wait: jspi ? new WebAssembly.Suspending(wait) : () => -1,
    task_wake: (s) => waits.get(s)?.(),
    // no debugger here (a host with one gives `opts.debugger`: `say` is async, see docs/web-host.md)
    debug_say: opts.debugger ? new WebAssembly.Suspending((p, n, mail) => opts.debugger.say(u8().slice(p >>> 0, (p >>> 0) + n), mail >>> 0, view())) : () => -1,
    debug_take: opts.debugger ? (p, cap) => opts.debugger.take(p >>> 0, cap >>> 0, u8()) : () => 0,
    // no network here: a request fails at once with the message `http_error` gives (docs/web-host.md)
    http_start: () => -1,
    http_status: () => -1,
    http_headers: () => 0,
    http_chunk: () => -1,
    http_wait: () => {},
    http_close: () => {},
    http_error: (_h, buf, cap) => {
      const b = enc.encode('no network in this host');
      u8().set(b.subarray(0, Math.min(b.length, cap)), buf >>> 0);
      return b.length;
    },
    // no WebSocket here: a connection of the `websocket` package fails at once
    ws_open: () => -1,
    ws_state: () => -1,
    ws_wait: () => {},
    ws_recv: () => -1,
    ws_send: () => -1,
    ws_close: () => {},
    ws_code: () => 0,
    ws_info: () => 0,
    ws_release: () => {},
    // one program, one file system: a file lock of the `sqlite` package is always free
    web_lock_try: () => 1,
    web_lock_release: () => {},
    fmt_f64: (mode, prec, v, buf, cap) => {
      const b = enc.encode(formatFloat(mode, prec, v));
      if (cap > 0) {
        const n = Math.min(b.length, cap - 1);
        u8().set(b.subarray(0, n), buf >>> 0);
        u8()[(buf >>> 0) + n] = 0;
      }
      return b.length;
    },
    parse_f64: (p, n) => {
      // like C strtod: also `inf`, `infinity`, and `nan` in any case
      const s = str(p >>> 0, n).trim();
      const m = /^([+-]?)(inf|infinity|nan)$/i.exec(s);
      if (m) return m[2].toLowerCase() === 'nan' ? NaN : m[1] === '-' ? -Infinity : Infinity;
      const v = Number(s);
      return Number.isNaN(v) ? parseFloat(s) : v;
    },
    fmod: (a, b) => a % b,
    ln: Math.log,
    round: (x) => (x < 0 ? -Math.round(-x) : Math.round(x)),
    fmin: (a, b) => (Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.min(a, b)),
    fmax: (a, b) => (Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.max(a, b)),
  };

  // an address above 2 GiB comes as a negative number (no function of WASI has a negative argument)
  const unsigned = (f) => (...a) => f(...a.map((x) => (typeof x === 'number' ? x >>> 0 : x)));
  const module = wasm instanceof WebAssembly.Module ? wasm : await WebAssembly.compile(wasm);
  const imports = { wasi_snapshot_preview1: {}, env: {} };
  for (const imp of WebAssembly.Module.imports(module)) {
    const table = imp.module === 'env' ? envImports : wasi;
    const f = table[imp.name] ?? (imp.module === 'env' ? Math[imp.name] : undefined);
    imports[imp.module] ??= {};
    imports[imp.module][imp.name] = (f && imp.module !== 'env' ? unsigned(f) : f) ?? (() => {
      throw new Error(`the host does not provide ${imp.module}.${imp.name}`);
    });
  }
  // a program that waits for its input: the read leaves the stack until there is some
  const reads = opts.waits && jspi;
  if (reads && imports.wasi_snapshot_preview1.fd_read) {
    const readNow = imports.wasi_snapshot_preview1.fd_read;
    imports.wasi_snapshot_preview1.fd_read = new WebAssembly.Suspending(async (fd, ...rest) => {
      if (fd === 0 && (!pendingIn || pendingIn.length === 0)) pendingIn = await stdin();
      return fd === 0 && !pendingIn ? readNow(fd, 0, 0, rest[2]) : readNow(fd, ...rest);
    });
  }
  const instance = await WebAssembly.instantiate(module, imports);
  memory = instance.exports.memory;
  try {
    if (reads || (jspi && (imports.env.task_wait || opts.debugger))) {
      if (instance.exports.sr_wasm_task_run) runTask = WebAssembly.promising(instance.exports.sr_wasm_task_run);
      const main = WebAssembly.promising(instance.exports._start)();
      await Promise.race([main, failed]);
      ended ??= new Exit(0);
    } else {
      instance.exports._start();
    }
    return 0;
  } catch (e) {
    if (e instanceof Exit) return e.code;
    // what it printed before
    try { instance.exports.sr_wasm_flush?.(); } catch { /* it died while it wrote */ }
    const err = (s) => out[2](enc.encode(s));
    if (opts.trace) err(`${e.stack}\n`);
    if (e instanceof RangeError) {
      err(`panic: recursion too deep ${inTask ? 'in a task ' : ''}(stack overflow)\n`);
      return 101;
    }
    err(`error: the program stopped: ${e.message}\n`);
    return 134;
  }
}
