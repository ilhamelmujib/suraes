// The loader of a Suraes ui app in a browser. The same file for every app; all the logic is in
// the app's wasm (ui/src/web.sur). This file starts the module, gives it the part of WASI that
// the runtime uses (a file system in memory, filled from files.json), and a few `env.web_*`
// functions: put pixels on the canvas, wait for events (WebAssembly.Suspending, so the app's
// loop can wait without returning), and one `web_call` for everything else. Events are written
// into a buffer of the app's memory as records: u32 type, u32 byte count of the text after the
// record, six f64, the text (UTF-8, padded to 8).
'use strict';
const enc = new TextEncoder();
const dec = new TextDecoder();
const cv = document.getElementById('screen');
const ctx = cv.getContext('2d');
const ta = document.getElementById('keys');
const live = document.getElementById('say');
const liveNow = document.getElementById('sayNow');
const tree = document.getElementById('tree');
let mem, buf = 0, half = 0, ready = false;
const u8 = () => new Uint8Array(mem.buffer);
const dv = () => new DataView(mem.buffer);
const text = (p, n) => dec.decode(new Uint8Array(mem.buffer, p >>> 0, n));

// ---------- files: a file system in memory ----------
const files = new Map();
const lazy = {}; // path -> URL of files fetched when the app first opens them (assets)
const dirs = new Set(['/']);
// 3 is the working directory and 4 the root, the folders the runtime expects to be open
const fds = new Map([[3, { path: '/', dir: true }], [4, { path: '/', dir: true }]]);
let nextFd = 5;
const parent = (p) => p.slice(0, Math.max(p.lastIndexOf('/'), 1));
const join = (d, r) => {
  const parts = d === '/' ? [] : d.split('/').filter(Boolean);
  for (const s of r.split('/')) s === '..' ? parts.pop() : s && s !== '.' && parts.push(s);
  return '/' + parts.join('/');
};
const path = (fd, p, n) => { const d = fds.get(fd); return d && d.dir ? join(d.path, text(p, n)) : null; };
const put = (path, bytes) => {
  for (let d = parent(path); d !== '/'; d = parent(d)) dirs.add(d);
  files.set(path, bytes);
};
// a file grows by doubling its buffer: the array is a view of the length the file has
const grown = (a, need) => {
  if (a.buffer.byteLength >= a.byteOffset + need) return new Uint8Array(a.buffer, a.byteOffset, need);
  const b = new Uint8Array(Math.max(need, a.length * 2, 1024));
  b.set(a);
  return b.subarray(0, need);
};

// ---------- storage that lasts: what is written under /home is kept in IndexedDB ----------
// One database for each app (its id in files.json and the page's folder). `meta` has a record
// for each file or folder, `chunks` the files in pieces of 64 KiB, so that a database file of
// megabytes is not written again whole for one page that changed. Everything is read before the
// app starts (it reads files without waiting); writes go out as soon as the program gives way, when the
// page is hidden, and when the app asks for them (`fsync`: the call waits and tells if it failed).
const HOME = '/home', CACHE = '/home/.cache', CHUNK = 65536, CAP = 64 << 20, NOTSUP = 58;
let db = null, failed = false, timer = 0, saving = Promise.resolve(), asked = false;
const dirty = new Map(); // path -> the chunks that changed, or true for all of it
const mtime = new Map();
const kept = (p) => p === HOME || p.startsWith(HOME + '/');
const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
function touch(p, from = -1, to = 0) { // bytes from..to of p changed (from -1: all of it)
  if (!kept(p)) return;
  mtime.set(p, Date.now());
  let d = dirty.get(p);
  if (from < 0) dirty.set(p, true);
  else if (d !== true) { d ??= dirty.set(p, new Set()).get(p); for (let i = Math.floor(from / CHUNK); i <= Math.floor((to - 1) / CHUNK); i++) d.add(i); }
  // as soon as the program gives way (the next frame's wait): a page that is reloaded or closed keeps
  // what was written, but for a write still on its way to the database at that moment
  if (db && !timer) timer = setTimeout(() => { timer = 0; save(); }, 0);
}
// the cache folder may be emptied: past 64 MB the oldest files go
function evict() {
  let total = 0;
  const cached = [...files].filter(([p]) => p.startsWith(CACHE + '/')).map(([p, a]) => { total += a.length; return [p, a.length]; });
  cached.sort((x, y) => (mtime.get(x[0]) ?? 0) - (mtime.get(y[0]) ?? 0));
  for (const [p, n] of cached) if (total > CAP) { total -= n; files.delete(p); dirty.set(p, true); }
}
function save() {
  saving = saving.then(async () => {
    if (!db || failed || !dirty.size) return;
    const batch = [...dirty];
    dirty.clear();
    evict();
    try {
      const tx = db.transaction(['meta', 'chunks'], 'readwrite');
      const meta = tx.objectStore('meta'), chunks = tx.objectStore('chunks');
      for (const [p, what] of batch) {
        const a = files.get(p);
        if (what === true) chunks.delete(IDBKeyRange.bound([p, 0], [p, Infinity]));
        if (!a && !dirs.has(p)) { meta.delete(p); continue; }
        meta.put({ path: p, dir: !a, size: a ? a.length : 0, t: mtime.get(p) ?? Date.now() });
        if (!a) continue;
        const last = Math.floor((a.length - 1) / CHUNK);
        for (const i of what === true ? Array.from({ length: last + 1 }, (_, k) => k) : what) if (i <= last) chunks.put(a.slice(i * CHUNK, (i + 1) * CHUNK), [p, i]);
      }
      await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
      if (!asked) { asked = true; navigator.storage?.persist?.().catch(() => {}); }
    } catch (e) {
      failed = true;
      console.warn('suraes: storage is full or refused, what is written now is kept in memory only:', e);
    }
  });
  return saving;
}
async function restore(name) {
  try {
    db = await new Promise((ok, no) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'path' }); r.result.createObjectStore('chunks'); };
      r.onsuccess = () => ok(r.result);
      r.onerror = r.onblocked = () => no(r.error);
    });
    const tx = db.transaction(['meta', 'chunks']);
    const [metas, keys, vals] = await Promise.all([done(tx.objectStore('meta').getAll()), done(tx.objectStore('chunks').getAllKeys()), done(tx.objectStore('chunks').getAll())]);
    const by = new Map();
    keys.forEach((k, i) => { if (!by.has(k[0])) by.set(k[0], []); by.get(k[0]).push([k[1], vals[i]]); });
    for (const m of metas) {
      mtime.set(m.path, m.t);
      if (m.dir) { dirs.add(m.path); continue; }
      const a = new Uint8Array(m.size);
      for (const [i, c] of by.get(m.path) ?? []) a.set(c.subarray(0, Math.max(0, Math.min(c.length, m.size - i * CHUNK))), i * CHUNK);
      put(m.path, a);
    }
    evict();
  } catch (e) {
    db = null;
    console.warn('suraes: no storage in this browser or window (a private window?), files are kept in memory only:', e);
  }
}
addEventListener('pagehide', () => save());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && save());

// ---------- locks between tabs of one app (the sqlite package: a database file is opened by one tab) ----------
// Every tab reads the files into its own memory and writes whole pieces back, so two tabs that write
// the same file would undo each other's pages: a database must have one tab. `web_lock_try(path)` asks
// the browser's Web Locks for `name` without waiting (1: this tab has it, 0: another tab of the same
// origin holds it, or the browser has no Web Locks and nothing can be said); it is held until
// `web_lock_release(path)` (as many releases as tries) or until the tab goes. The lock's name is
// the app's id and the file's path.
let lockScope = '';
const held = new Map(); // name -> { n, free }
function lockTry(path) {
  const name = `${lockScope}:${path}`;
  const mine = held.get(name);
  if (mine) { mine.n++; return Promise.resolve(1); }
  if (!navigator.locks) return Promise.resolve(1);
  return new Promise((resolve) => {
    navigator.locks.request(`suraes:${name}`, { ifAvailable: true }, (lock) => {
      if (!lock) { resolve(0); return undefined; }
      resolve(1);
      return new Promise((free) => held.set(name, { n: 1, free }));
    }).catch(() => resolve(1));
  });
}
function lockRelease(path) {
  const name = `${lockScope}:${path}`;
  const mine = held.get(name);
  if (mine && --mine.n === 0) { held.delete(name); mine.free(); }
}

// ---------- a debugger (`suraes app web debug`, contract: Suraes' docs/web-host.md) ----------
// A program built for one gives its lines to `debug_say`, which leaves it standing until the debugger says how
// to go on; the page goes on living. The tool's server passes the lines on: `debug/open` and `debug/say` take
// them, and `debug/hear` answers with what the debugger said. The key is in the page the server gave.
const dbg = { key: window.suraesDebug, lines: [], mail: 0, isOpen: false, isGone: false, goes: false, free: null };
const dbgAsk = (what, body = '', more = {}) => fetch('debug/' + what, { method: 'POST', headers: { 'X-Suraes-Debug': dbg.key }, body, cache: 'no-store', ...more });
function dbgHeard(l) {
  dbg.lines.push(l);
  if (mem && dbg.mail) dv().setUint32(dbg.mail, 1, true);
  if ('goiukq'.includes(l[0])) { dbg.goes = true; dbg.free?.(); }
}
async function dbgHear() {
  while (!dbg.isGone) {
    try {
      const r = await dbgAsk('hear');
      if (!r.ok) throw 0;
      for (const l of (await r.text()).split('\n')) if (l) dbgHeard(l);
    } catch (e) { dbg.isGone = true; dbgHeard('q'); }
  }
}
async function dbgSay(p, n, mail) {
  if (!dbg.key || dbg.isGone) return -1;
  const said = u8().slice(p >>> 0, (p >>> 0) + n);
  dbg.mail = mail >>> 0;
  dbg.goes = false;
  const stands = new Promise((ok) => { dbg.free = ok; });
  let r = null;
  try { r = await dbgAsk(dbg.isOpen ? 'say' : 'open', said); } catch (e) { /* the server is gone */ }
  if (!r?.ok) { dbg.isGone = true; dbg.free = null; return -1; }
  if (!dbg.isOpen) { dbg.isOpen = true; dbgHear(); }
  // (a step is over before anyone could read this)
  const told = setTimeout(() => { dbgSign.hidden = false; }, 200);
  if (!dbg.goes) await stands;
  clearTimeout(told);
  dbgSign.hidden = true;
  dbg.free = null;
  return 0;
}
function dbgTake(p, cap) {
  let s = '';
  while (dbg.lines.length && s.length + dbg.lines[0].length < cap) s += dbg.lines.shift() + '\n';
  u8().set(enc.encode(s), p >>> 0);
  return s.length;
}
const dbgSign = document.createElement('div');
if (dbg.key) {
  dbgSign.hidden = true;
  dbgSign.textContent = 'Paused in the debugger';
  dbgSign.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:99px;background:#1c1c1e;color:#fff;font:13px system-ui,sans-serif;z-index:9;pointer-events:none';
  document.body.appendChild(dbgSign);
  addEventListener('pagehide', () => { if (dbg.isOpen && !dbg.isGone) dbgAsk('bye', '', { keepalive: true }).catch(() => {}); });
}

// ---------- events ----------
const queue = [];
let waiter = null;
function push(type, a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, str = '') {
  // what is pressed or scrolled while the program stands still is not done later; letting go is told
  if (dbg.free && ((type === 1 && a !== 2 && a !== 3) || type === 3 || (type === 4 && a))) return;
  const last = queue[queue.length - 1];
  const rec = [type, a, b, c, d, e, f, str];
  // a pointer move that nobody has read yet is replaced by the next one
  if (last && type === 1 && last[0] === 1 && (a === 1 || a === 4) && last[1] === a && last[6] === f) queue[queue.length - 1] = rec;
  else queue.push(rec);
  if (waiter) waiter();
}
function flush() {
  const view = dv();
  let at = buf;
  while (queue.length) {
    const [type, a, b, c, d, e, f, str] = queue[0];
    const bytes = enc.encode(str);
    const size = 56 + ((bytes.length + 7) & ~7);
    if (at + size > buf + half) break;
    queue.shift();
    view.setUint32(at, type, true);
    view.setUint32(at + 4, bytes.length, true);
    [a, b, c, d, e, f].forEach((v, i) => view.setFloat64(at + 8 + 8 * i, v, true));
    u8().set(bytes, (at + 56) >>> 0);
    at += size;
  }
  return at - buf;
}
// waits for events (mode 0, at most `ms`, none: forever) or for the next frame (mode 1)
function wait(mode, ms) {
  return new Promise((resolve) => {
    if (mode === 1) return requestAnimationFrame(() => resolve(flush()));
    let timer = 0;
    const done = () => { waiter = null; clearTimeout(timer); resolve(flush()); };
    if (queue.length) return done();
    waiter = done;
    if (ms >= 0) timer = setTimeout(done, ms);
  });
}

// ---------- the network: `fetch` for the app's http (the contract of runtime/net.sur and std/httpclient.sur) ----------
// A request is a handle; the app asks for its head (`http_status`), its headers and the pieces of its
// body as they arrive (`http_chunk`), and waits for the next news with `http_wait`. The browser
// follows redirects, sends no cookies unless asked, and says only "network error" for a refused name,
// a refused connection and a CORS refusal alike.
const reqs = new Map();
let nextReq = 1;
const NETWORK = 'network error (the server cannot be reached, the name is unknown, or the browser did not let this page read the answer: CORS, mixed content)';
const give = (s, p, cap) => { const b = enc.encode(s); if (b.length <= cap) u8().set(b, p >>> 0); return b.length; };
function httpStart(method, url, lines, body, ms, flags) {
  const r = { q: [], head: null, done: false, err: '', waiters: [], ctl: new AbortController(), timer: 0 };
  const poke = () => { const w = r.waiters; r.waiters = []; w.forEach((f) => f()); };
  const arm = () => { clearTimeout(r.timer); if (ms > 0 && !r.done) r.timer = setTimeout(() => { r.err = `timed out after ${(ms / 1000).toFixed(1)} seconds`; r.ctl.abort(); poke(); }, ms); };
  const headers = new Headers();
  for (const l of lines.split('\n')) { const i = l.indexOf(': '); if (i > 0) try { headers.append(l.slice(0, i), l.slice(i + 2)); } catch (e) { /* a header the browser refuses */ } }
  arm();
  fetch(url, { method, headers, body: body.length ? body : undefined, credentials: flags & 1 ? 'include' : 'omit', signal: r.ctl.signal, cache: 'no-store' }).then(async (resp) => {
    r.head = { status: resp.status, lines: [...resp.headers].map(([k, v]) => `${k}: ${v}`).join('\n') };
    poke();
    const rd = resp.body && resp.body.getReader();
    for (;;) {
      arm();
      const { done, value } = rd ? await rd.read() : { done: true };
      if (done) break;
      r.q.push(value);
      poke();
    }
    r.done = true; clearTimeout(r.timer); poke();
  }).catch(() => { clearTimeout(r.timer); r.err ||= r.ctl.signal.aborted ? 'cancelled' : NETWORK; poke(); });
  reqs.set(nextReq, r);
  return nextReq++;
}

// ---------- WebSocket: the page's own, for the websocket package (contract: docs/web-host.md `ws_*`) ----------
// A socket is a handle; its news (open, a message, close, a failure) come as events the app asks for:
// `ws_state`, `ws_recv` (the next whole message, text or binary), and `ws_wait` for the next news.
const socks = new Map();
let nextSock = 1;
function wsOpen(url, protocols) {
  const r = { q: [], state: 0, code: 0, reason: '', err: '', sub: '', waiters: [], ws: null };
  const poke = () => { const w = r.waiters; r.waiters = []; w.forEach((f) => f()); };
  try { r.ws = protocols.length ? new WebSocket(url, protocols) : new WebSocket(url); } catch (e) { return -1; }
  r.ws.binaryType = 'arraybuffer';
  // WebKit closes a socket to a port it blocks without an event: look once it has had its chance
  const look = () => { if (r.state !== 0) return; if (r.ws.readyState === 3) { r.state = -1; r.err = r.err || 'the browser closed the socket at once (a port it does not allow?)'; poke(); } else setTimeout(look, 100); };
  setTimeout(look, 50);
  r.ws.onopen = () => { r.state = 1; r.sub = r.ws.protocol; poke(); };
  r.ws.onmessage = (e) => { r.q.push(typeof e.data === 'string' ? [0, enc.encode(e.data)] : [1, new Uint8Array(e.data)]); poke(); };
  r.ws.onerror = () => { r.err = 'the browser could not keep the connection (the server is not there, refused the handshake or the subprotocol, or the page is https and the URL ws://)'; poke(); };
  r.ws.onclose = (e) => { r.state = r.state ? 2 : -1; r.code = e.code; r.reason = e.reason; poke(); };
  socks.set(nextSock, r);
  return nextSock++;
}

// ---------- tasks (docs/web-host.md): each runs on a stack of its own, which JavaScript Promise Integration leaves at a wait ----------
// A program of a compiler with tasks imports `task_start` (the host starts `sr_wasm_task_run` for stack
// `s` on a stack of its own, once the caller waits), `task_wait` and `task_wake`; others never call them.
let runTask = null, ended = null, endTasks;
const taskWaits = new Map(); // stack -> what ends its wait
const failedTasks = new Promise((_, no) => { endTasks = no; });
failedTasks.catch(() => {});
const endAll = (e) => { if (!ended) { ended = e; endTasks(e); } }; // after a trap or an exit nothing goes on
let turn = performance.now();
const later = (f, ms) => setTimeout(() => { turn = performance.now(); f(); }, ms);
const taskWait = (s, ms) => new Promise((ok) => {
  s >>>= 0;
  let timer;
  const go = () => { if (!ended) ok(0); };
  taskWaits.set(s, () => {
    taskWaits.delete(s); clearTimeout(timer);
    // tasks that wake each other all the time must not keep timers and painting from running
    if (performance.now() - turn > 10) later(go, 0); else go();
  });
  if (ms >= 0) timer = later(() => { taskWaits.delete(s); go(); }, Math.min(ms, 2 ** 31 - 1));
});

// ---------- the screen ----------
let image = null, imageKey = '';
function present(p, pw, ph, x, y, w, h) {
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const key = `${mem.buffer.byteLength}/${p}/${pw}/${ph}`;
  if (key !== imageKey) {
    image = new ImageData(new Uint8ClampedArray(mem.buffer, p >>> 0, pw * ph * 4), pw, ph);
    imageKey = key;
  }
  ctx.putImageData(image, 0, 0, x, y, w, h);
}
function measure() {
  const r = cv.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.max(1, Math.round(r.width * dpr));
  const ph = Math.max(1, Math.round(r.height * dpr));
  const inset = (s) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(s)) || 0;
  push(2, r.width, r.height, dpr, pw, ph, 0,
    ['top', 'left', 'bottom', 'right'].map((s) => inset('--sa-' + s)).join(' '));
}
new ResizeObserver(() => { measure(); if (typeof sentScale === 'number' && sentScale && textScale() !== sentScale) theme(); }).observe(cv);
// a change of pixel density with the same size (a window moved to another screen) is a new size for the app
(function watchDensity() { const m = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`); m.addEventListener('change', () => { measure(); watchDensity(); }, { once: true }); })();

// ---------- the pointer, the wheel, the keyboard ----------
const mods = (e) => (e.shiftKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.altKey ? 4 : 0) | (e.metaKey ? 8 : 0);
const where = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const kind = { pointerdown: 0, pointermove: 1, pointerup: 2, pointercancel: 3 };
for (const name in kind) {
  cv.addEventListener(name, (e) => {
    const [x, y] = where(e);
    if (name === 'pointerdown') { cv.setPointerCapture(e.pointerId); keep(); }
    if (name === 'pointerup' || name === 'pointercancel') cv.releasePointerCapture?.(e.pointerId);
    const type = e.pointerType === 'mouse' ? 0 : e.pointerType === 'pen' ? 2 : 1;
    // a mouse moving with no button is a hover, not a drag
    const k = name === 'pointermove' && e.pointerType === 'mouse' && !e.buttons ? 4 : kind[name];
    push(1, k, x, y, e.timeStamp / 1000, type * 16 + (e.button > 0 ? e.button : 0), e.pointerId * 16 + mods(e));
    if (name !== 'pointermove') e.preventDefault();
  });
}
cv.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && push(1, 5, -1, -1, e.timeStamp / 1000, 0, 0));
cv.addEventListener('contextmenu', (e) => e.preventDefault());
let pinchTimer = 0;
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const [x, y] = where(e);
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? cv.clientHeight : 1;
  let k = 0;
  // Ctrl and the wheel is how a browser says "pinch"
  if (e.ctrlKey) { k = pinchTimer ? 2 : 1; clearTimeout(pinchTimer); pinchTimer = setTimeout(() => { pinchTimer = 0; push(3, 3, x, y); }, 150); }
  push(3, k, x, y, -e.deltaY * unit, -e.deltaX * unit, mods(e));
}, { passive: false });
// a pinch on a trackpad in Safari
let lastScale = 1;
for (const n of ['gesturestart', 'gesturechange', 'gestureend']) {
  cv.addEventListener(n, (e) => {
    e.preventDefault();
    const [x, y] = where(e);
    if (n === 'gesturestart') lastScale = 1;
    push(3, n === 'gesturestart' ? 4 : n === 'gestureend' ? 6 : 5, x, y, e.scale / lastScale - 1, 0, 0);
    lastScale = e.scale;
  });
}
const names = { Tab: 'tab', Enter: 'enter', ' ': 'space', Escape: 'escape', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', PageUp: 'pageup', PageDown: 'pagedown', Home: 'home', End: 'end', Backspace: 'backspace', Delete: 'delete' };
let field = 0; // 0 no field, 1 a field of one line, 2 a field of many lines, 3 selected text to copy, 4 and 5 a code editor
let fieldSeq = 0; // how many times the app told the field what to hold, as of the text in it
let shortcuts = [];
const combo = (e) => ['cmd', 'ctrl', 'alt', 'shift'].filter((m, i) => [e.metaKey, e.ctrlKey, e.altKey, e.shiftKey][i]).join('+');
function keyEvent(e) {
  if (e.isComposing || e.keyCode === 229) return;
  const name = names[e.key] ?? e.key.toLowerCase();
  const down = e.type === 'keydown';
  const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
  // Tab moves through the elements of the tree (accessibility section); the app hears of it by the focus that follows
  if (name === 'tab' && plain && down && field < 4 && tabMove(e)) return;
  if (!down && (name === 'space' || name === 'enter') && inTree(document.activeElement)) { e.preventDefault(); return; }
  if (down && (name === 'space' || name === 'enter') && inTree(document.activeElement)) keyPressed = performance.now();
  push(4, down ? 1 : 0, e.repeat ? 1 : 0, 0, 0, 0, 0, `${name}\u001f${combo(e)}`);
  if (!down) return;
  const command = e.metaKey || e.ctrlKey || e.altKey;
  const typing = field && field !== 3;
  const swallow = name === 'tab' || name === 'escape' || (name === 'enter' && field !== 2)
    || (field > 3 && codeKey(e, name))
    || (!typing && !command && /^(space|left|right|up|down|pageup|pagedown|home|end|backspace)$/.test(name))
    || (command && shortcuts.includes((combo(e) + '+' + name)));
  if (swallow) e.preventDefault();
}
// the keys a code editor takes itself (`Ui.editKey`, `Ui.key`): the hidden field holds only the lines round
// the caret. Copying and cutting are the field's own while it holds all that is selected (4, not 5)
const main = /Mac|iPhone|iPad/.test(navigator.platform) ? 'metaKey' : 'ctrlKey';
function codeKey(e, name) {
  if (/^(left|right|up|down|home|end|pageup|pagedown|backspace|delete)$/.test(name)) return true;
  return e[main] && (/^[azydl/[\]]$/.test(name) || (name === 'k' && e.shiftKey) || (field === 5 && /^[cx]$/.test(name)));
}
addEventListener('keydown', keyEvent, true);
addEventListener('keyup', keyEvent, true);

// ---------- the hidden field: text, the caret, input methods ----------
let composing = false, markFrom = -1, markTo = -1, composed = '';
function sync() {
  if (!ready) return;
  const dir = ta.selectionDirection === 'backward' ? 1 : 0;
  push(5, ta.selectionStart, ta.selectionEnd, markFrom, markTo, dir + 2 * fieldSeq, composing ? 1 : 0, ta.value);
}
ta.addEventListener('compositionstart', () => { composing = true; markFrom = ta.selectionStart; markTo = markFrom; composed = ''; });
ta.addEventListener('compositionupdate', (e) => { composed = e.data; });
ta.addEventListener('input', () => {
  if (composing) markTo = markFrom + composed.length;
  sync();
});
ta.addEventListener('compositionend', () => { composing = false; markFrom = markTo = -1; sync(); });
document.addEventListener('selectionchange', () => { if (document.activeElement === ta && field && !composing) sync(); });
ta.addEventListener('paste', (e) => { clip = e.clipboardData.getData('text'); });
ta.addEventListener('copy', () => { clip = ta.value.slice(ta.selectionStart, ta.selectionEnd); });
ta.addEventListener('cut', () => { clip = ta.value.slice(ta.selectionStart, ta.selectionEnd); });
// the field is the keyboard's target while the page has the focus; a tap gives it the focus
// inside the gesture (a phone shows its keyboard only for that), without a keyboard until the
// app asks for one
function keep() { if (document.activeElement !== ta) ta.focus({ preventScroll: true }); }
let clip = '';

// ---------- what the app asks for ----------
const cursors = { default: 'default', pointer: 'pointer', text: 'text', grab: 'grab', crosshair: 'crosshair', resizeAcross: 'ew-resize', resizeDown: 'ns-resize' };
// `suraes app web dev`: the script it adds to the page calls this before it loads the page again with new
// code. The app says what it holds (op 38) and the next program asks for it (op 37). What was
// kept is taken once: a page that the user loads again starts anew.
const KEPT = 'suraes:kept:' + location.pathname;
let keptNow = null;
// Its press-to-find (`find on` for the tool): the app is told, and says where its code makes what was pressed (op 39).
window.suraesFind = (on) => push(13, on ? 1 : 0);
// What an editor's caret is at is framed for a moment.
let unmark = 0;
window.suraesMark = (place) => { clearTimeout(unmark); push(14, 0, 0, 0, 0, 0, 0, place); unmark = setTimeout(() => push(14), 2000); };
window.suraesKeep = () => new Promise((ok) => { keptNow = ok; push(12); setTimeout(ok, 1500); });
function call(op, p, n) {
  const s = text(p, n);
  const a = s.split('\u001f');
  let out = '';
  switch (op) {
    case 1: document.title = s; break;
    case 2: cv.style.cursor = cursors[s] ?? 'default'; break;
    case 3: setField(a); break;
    case 4: clip = s; navigator.clipboard?.writeText(s).catch(() => {}); break;
    case 5: out = clip; break;
    case 6: window.open(a[0], a[1] || '_blank', 'noopener'); break;
    case 7: if (!navigator.share) return -1; navigator.share({ text: a[0], title: a[1] }).catch(() => {}); break;
    case 8: if (!navigator.vibrate) return -1; navigator.vibrate(+a[0] || 10); break;
    case 9: announce(s); break;
    case 10: history[a[0] === 'push' ? 'pushState' : 'replaceState']({ d: +a[2] }, '', '#' + a[1]); break;
    case 11: history.go(-(+s || 1)); break;
    case 12: renderTree(s); break;
    case 13: shortcuts = s ? a : []; break;
    case 14: out = navigator.onLine ? '1' : '0'; break;
    case 15: out = (navigator.languages || [navigator.language]).join(','); break;
    case 16: out = [matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0, /Mac|iPhone|iPad/.test(navigator.platform) ? 1 : 0, location.hash.slice(1)].join(' '); break;
    case 17: download(a[0], a[1], p + enc.encode(a[0] + '\u001f' + a[1] + '\u001f').length, n - enc.encode(a[0] + '\u001f' + a[1] + '\u001f').length); break;
    case 18: console.log(s); break;
    case 40: if (!window.suraesMedia) return -1; out = window.suraesMedia(a); break;
    default: { // a browser API that throws (private mode, blocked storage) is "not here", not a trap of the app
      let r;
      try { r = services(op, s, a, p, n); } catch (e) { console.warn('suraes: service ' + op + ' failed: ' + e); }
      if (r === undefined) return -1;
      out = r;
    }
  }
  const bytes = enc.encode(out);
  const room = Math.min(bytes.length, half);
  u8().set(bytes.subarray(0, room), (buf + half) >>> 0);
  return room;
}
function download(name, type, p, n) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([u8().slice(p >>> 0, (p >>> 0) + n)], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// the field: mode, text, selection from, to, backward, keyboard kind, enter key, autocomplete,
// then the caret's rectangle (x, y, width, height) in CSS pixels
function setField([mode, value, from, to, back, kindName, enter, auto, x, y, w, h, seq]) {
  field = +mode;
  if (!field) { ta.inputMode = 'none'; if (!composing) ta.value = ''; labelField(); return; }
  ta.readOnly = field === 3;
  ta.inputMode = field === 3 ? 'none' : { number: 'numeric', phone: 'tel', email: 'email', url: 'url', decimal: 'decimal', search: 'search' }[kindName] || 'text';
  ta.enterKeyHint = enter || 'enter';
  ta.autocomplete = auto || 'off';
  caretBox = `left:${x}px;top:${y}px;width:${Math.max(w, 2)}px;height:${Math.max(h, 16)}px`;
  ta.style.cssText = caretBox;
  labelField();
  // text the person typed that the app has not read yet is newer than what it says now
  if (composing || queue.some((e) => e[0] === 5)) return;
  fieldSeq = +seq;
  if (ta.value !== value) ta.value = value;
  if (ta.selectionStart !== +from || ta.selectionEnd !== +to) ta.setSelectionRange(+from, +to, +back ? 'backward' : 'forward');
  if (document.activeElement !== ta) ta.focus({ preventScroll: true });
}
// ---------- accessibility: the tree of elements, the focus, the live regions ----------
// The canvas says nothing to assistive technology, so the page keeps a tree of elements made from what the
// app sends (`sendTree` in src/web.sur): groups and the things a screen reader lands on, at their real boxes,
// with WAI-ARIA roles and states. The elements are made once and updated in place (keeping the focus). The
// page's focus and the app's are one thing: an element that takes the focus tells the app (event 20); where
// the app's own focus goes (an arrow in a row of tabs, a dialog opening) the page's follows. Tab moves through
// the elements in the app's order and leaves the page at either end (a dialog wraps it). While a field is
// edited the hidden `textarea` is the field to a screen reader, over the field's box.
const SEPARATOR = '\u001f';
const NAMED = new Set(['dialog', 'list', 'table', 'navigation', 'region', 'group', 'tablist', 'radiogroup', 'menu', 'toolbar']);
const BUTTONS = new Set(['button', 'tab', 'radio', 'menuitem']);
const els = new Map();   // key -> element
let order = [];          // the elements the keyboard reaches, in order
let focusSeen = null;    // where the app said its focus was, in the last tree
let focusAsked = null;   // the path this page asked the app to focus, until the app says so
let focusTimer = 0, routeSeen = -1, hadModal = false, opener = '', caretBox = '', keyPressed = -1e9;
const inTree = (el) => !!el && tree.contains(el);
const idOf = (key) => 'ui-' + key.replace(/\s+/g, '_');

function announce(s) {
  const region = s[0] === '!' ? liveNow : live;
  if (region === liveNow) s = s.slice(1);
  region.textContent = '';
  setTimeout(() => { region.textContent = s; }, 20);
}

// one line of the tree: depth, role, name, text, states, level, place, of, now, readout, x, y, w, h, path, described by, flags
function parseLine(line) {
  const f = line.split(SEPARATOR);
  const t = (v) => v.replace(/\u001e/g, '\n');
  return { depth: +f[0], role: f[1], name: t(f[2]), text: t(f[3]), states: new Set(f[4] ? f[4].split(',') : []), level: +f[5], pos: +f[6], of: +f[7], now: f[8], readout: t(f[9]),
    x: +f[10], y: +f[11], w: +f[12], h: +f[13], path: f[14], desc: f[15], flags: f[16] || '', id: f[17] || '', children: [] };
}

function make(n) {
  const el = document.createElement(BUTTONS.has(n.role) && !n.flags.includes('g') ? 'button' : 'div');
  if (el.tagName === 'BUTTON') el.type = 'button';
  el.addEventListener('click', (e) => {
    // a key already pressed it (Space and Enter are the app's); a click that follows must not press again
    if (e.detail === 0 && performance.now() - keyPressed < 400) return;
    if (el._path) push(6, 0, 0, 0, 0, 0, 0, el._path);
  });
  return el;
}

function attr(el, name, value) {
  const have = el._attrs || (el._attrs = {});
  if (value === null || value === undefined || value === false) {
    if (have[name] !== undefined) { el.removeAttribute(name); delete have[name]; }
  } else if (have[name] !== String(value)) { el.setAttribute(name, value); have[name] = String(value); }
}

function update(el, n, key) {
  const sig = JSON.stringify([n.role, n.name, n.text, [...n.states], n.level, n.pos, n.of, n.now, n.readout, n.x, n.y, n.w, n.h, n.desc, n.flags, n.id]);
  el._path = n.path; el._key = key; el._name = n.name; el._desc = n.desc; el._box = [n.x, n.y, n.w, n.h];
  const focusable = n.flags.includes('f');
  el._focusable = focusable;
  el._trap = n.states.has('trap');
  if (el._sig === sig) return;
  el._sig = sig;
  const r = n.role, st = n.states, group = n.flags.includes('g');
  const tag = el.tagName === 'BUTTON';
  if (r !== 'text' && !(tag && r === 'button')) attr(el, 'role', r === 'text' ? null : r); else attr(el, 'role', null);
  // a name for UI tests (`ui.showTestIds()`) is the element's own id, as the Appium suites look it up; ours are prefixed
  attr(el, 'id', n.id || idOf(key));
  const named = group ? NAMED.has(r) : !['text', 'heading', 'alert'].includes(r);
  attr(el, 'aria-label', named && n.name ? n.name : null);
  if (!group && (r === 'text' || r === 'heading' || BUTTONS.has(r) || r === 'textbox' || r === 'alert') ) { if (el.textContent !== n.text) el.textContent = n.text; }
  else if (!group && el.textContent) el.textContent = '';
  attr(el, 'aria-level', r === 'heading' ? n.level || 2 : null);
  attr(el, 'aria-posinset', n.pos > 0 && n.of > 0 ? n.pos : null);
  attr(el, 'aria-setsize', n.pos > 0 && n.of > 0 ? n.of : null);
  const checkable = r === 'checkbox' || r === 'switch' || r === 'radio';
  attr(el, 'aria-checked', checkable ? String(st.has('checked')) : null);
  attr(el, 'aria-selected', r === 'tab' || st.has('selected') ? String(st.has('selected')) : null);
  attr(el, 'aria-expanded', st.has('expanded') ? 'true' : st.has('collapsed') ? 'false' : null);
  attr(el, 'aria-disabled', st.has('disabled') ? 'true' : null);
  attr(el, 'aria-invalid', st.has('invalid') ? 'true' : null);
  attr(el, 'aria-required', st.has('required') ? 'true' : null);
  attr(el, 'aria-current', st.has('current') ? 'page' : null);
  attr(el, 'aria-busy', st.has('busy') ? 'true' : null);
  attr(el, 'aria-haspopup', st.has('haspopup') ? 'menu' : null);
  attr(el, 'aria-readonly', st.has('readonly') ? 'true' : null);
  attr(el, 'aria-modal', st.has('modal') ? 'true' : null);
  attr(el, 'aria-sort', st.has('sortasc') ? 'ascending' : st.has('sortdesc') ? 'descending' : null);
  attr(el, 'aria-multiline', r === 'textbox' && n.flags.includes('m') ? 'true' : null);
  const ranged = r === 'slider' || (r === 'progressbar' && n.now !== '');
  attr(el, 'aria-valuemin', ranged ? 0 : null);
  attr(el, 'aria-valuemax', ranged ? 100 : null);
  attr(el, 'aria-valuenow', ranged ? Math.round(parseFloat(n.now) * 100) : null);
  attr(el, 'aria-valuetext', ranged && n.readout ? n.readout : null);
  attr(el, 'aria-hidden', n.path === 'toast' ? 'true' : null);
  attr(el, 'tabindex', focusable ? 0 : tag ? -1 : null);
  const s = el.style;
  s.left = n.x + 'px'; s.top = n.y + 'px'; s.width = n.w + 'px'; s.height = n.h + 'px';
}

// puts `nodes` under `parent`, in order, reusing the elements it has
function axPlace(parent, nodes, seen) {
  let ref = parent.firstChild;
  for (const n of nodes) {
    let key = n.path, k = 1;
    while (seen.has(key)) key = n.path + '~' + k++;
    seen.add(key);
    let el = els.get(key);
    if (!el) { el = make(n); els.set(key, el); }
    update(el, n, key);
    if (el === ref) ref = ref.nextSibling; else parent.insertBefore(el, ref);
    // (a leaf's own text is its content, not a child to remove)
    if (n.children.length || n.flags.includes('g')) axPlace(el, n.children, seen);
  }
  while (ref) { const next = ref.nextSibling; ref.remove(); ref = next; }
}

function renderTree(s) {
  const lines = s.split('\n');
  const head = lines[0].split(SEPARATOR);
  const top = [];
  const stack = [{ children: top, depth: -1 }];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const n = parseLine(lines[i]);
    while (stack.length > 1 && stack[stack.length - 1].depth >= n.depth) stack.pop();
    stack[stack.length - 1].children.push(n);
    stack.push(n);
  }
  const seen = new Set();
  const active = document.activeElement;
  axPlace(tree, top, seen);
  for (const k of [...els.keys()]) if (!seen.has(k)) els.delete(k);
  order = [...tree.querySelectorAll('[tabindex="0"]')].filter((e) => e._focusable);
  const modal = trapped();
  const focus = head[1] || '';
  // a dialog came: the focus goes into it, and comes back to where it was when it goes
  if (modal && !hadModal) { opener = inTree(active) ? active._path || '' : lastFocus(); const first = modal.querySelector('[tabindex="0"]'); if (first) first.focus({ preventScroll: true }); else { modal.tabIndex = -1; modal.focus({ preventScroll: true }); } }
  else if (!modal && hadModal && opener) { const back = [...els.values()].find((e) => e._path === opener && e._focusable); if (back) back.focus({ preventScroll: true }); opener = ''; }
  hadModal = !!modal;
  // a new screen: the reader is taken to its heading
  const route = +head[2] || 0;
  if (routeSeen >= 0 && route !== routeSeen) {
    const h = (modal || tree).querySelector('[role="heading"]');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  routeSeen = route;
  // what describes what (the target's own id: a test id, or ours)
  for (const e of els.values()) { const t = e._desc && els.get(e._desc); attr(e, 'aria-describedby', t ? t.id : null); }
  syncFocus(focus);
  labelField();
}
const lastFocus = () => focusSeen || '';
// the group that holds the focus while it is open (a dialog, a sheet or a menu), if there is one
const trapped = () => { for (const e of els.values()) if (e._trap && e.isConnected) return e; return null; };

// the app's focus moved: the page's follows, unless the page moved it first
function syncFocus(path) {
  if (path === focusSeen) return;
  focusSeen = path;
  if (focusAsked !== null) { if (path === focusAsked) focusAsked = null; return; }
  const a = document.activeElement;
  if (!path) { if (inTree(a) && a._focusable) a.blur(); return; }
  const el = [...els.values()].find((e) => e._path === path && e._focusable);
  if (!el || a === el) return;
  // a field being edited has the focus in the hidden field already
  if (a === ta && field && field !== 3) return;
  el.focus({ preventScroll: true });
}
tree.addEventListener('focusin', (e) => {
  const el = e.target;
  if (!el._focusable || !ready) return;
  if (el._path === focusSeen && focusAsked === null) return;
  focusAsked = el._path;
  clearTimeout(focusTimer);
  focusTimer = setTimeout(() => { focusAsked = null; }, 600);
  push(20, 0, 0, 0, 0, 0, 0, el._path);
});

// Tab: the next element of the app's order, wrapping inside a dialog and leaving the page at the ends
function tabMove(e) {
  if (!order.length) return false;
  const back = e.shiftKey;
  const act = document.activeElement;
  let i = order.indexOf(act);
  if (i < 0 && act === ta) i = order.findIndex((x) => x._path === focusSeen);
  const j = i < 0 ? (back ? order.length - 1 : 0) : i + (back ? -1 : 1);
  if (j >= 0 && j < order.length) { e.preventDefault(); order[j].focus({ preventScroll: true }); return true; }
  if (trapped()) { e.preventDefault(); order[back ? order.length - 1 : 0].focus({ preventScroll: true }); return true; }
  // past the end: the browser goes on from the last element (it is where the focus must be for that)
  if (act === ta || !inTree(act)) order[back ? 0 : order.length - 1].focus({ preventScroll: true });
  return true;
}

// the hidden field is the field's own element to a screen reader while it is edited
function labelField() {
  const editing = field && field !== 3;
  const el = editing ? [...els.values()].find((e) => e._path === focusSeen) : null;
  for (const e of els.values()) if (e._hid && e !== el) { e.removeAttribute('aria-hidden'); e._hid = false; }
  if (!editing) { ta.setAttribute('aria-hidden', 'true'); ta.removeAttribute('aria-label'); ta.removeAttribute('aria-describedby'); ta.removeAttribute('aria-invalid'); ta.tabIndex = -1; return; }
  ta.removeAttribute('aria-hidden');
  ta.tabIndex = -1;
  ta.setAttribute('aria-label', el ? el._name : '');
  const target = el && el._desc && els.get(el._desc);
  if (target) ta.setAttribute('aria-describedby', target.id); else ta.removeAttribute('aria-describedby');
  if (el && el.getAttribute('aria-invalid')) ta.setAttribute('aria-invalid', 'true'); else ta.removeAttribute('aria-invalid');
  if (el) { el.setAttribute('aria-hidden', 'true'); el._hid = true; const [x, y, w, h] = el._box; ta.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(w, 2)}px;height:${Math.max(h, 16)}px`; }
  else if (caretBox) ta.style.cssText = caretBox;
}

// ---------- the system: appearance, focus, the address ----------
const dark = matchMedia('(prefers-color-scheme: dark)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const more = matchMedia('(prefers-contrast: more)');
const forced = matchMedia('(forced-colors: active)');
// the browser's own text size over its default of 16 px: the app's text scale (page zoom is the
// canvas getting more or fewer pixels, not this)
const textScale = () => (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
const hex = (css) => { const m = css.match(/\d+(\.\d+)?/g) || [0, 0, 0]; return '#' + m.slice(0, 3).map((v) => (+v | 0).toString(16).padStart(2, '0')).join(''); };
const systemColor = (name, prop) => { const d = document.createElement('div'); d.style[prop] = name; document.body.appendChild(d); const c = getComputedStyle(d)[prop]; d.remove(); return hex(c); };
let sentScale = 0;
const theme = () => {
  sentScale = textScale();
  push(7, dark.matches ? 1 : 0, calm.matches ? 1 : 0, more.matches ? 1 : 0, forced.matches ? 1 : 0, sentScale, 0,
    forced.matches ? [systemColor('Canvas', 'backgroundColor'), systemColor('CanvasText', 'color'), systemColor('Highlight', 'backgroundColor')].join(' ') : '');
};
for (const m of [dark, calm, more, forced]) m.addEventListener('change', theme);
const life = () => push(8, document.visibilityState === 'hidden' ? 2 : document.hasFocus() ? 0 : 1);
document.addEventListener('visibilitychange', life);
addEventListener('focus', life);
addEventListener('blur', life);
addEventListener('popstate', () => push(9, history.state?.d ?? 1, 0, 0, 0, 0, 0, location.hash.slice(1)));
addEventListener('online', () => push(10, 1));
addEventListener('offline', () => push(10, 0));

// ---------- services: file pickers, saving, location, notifications, wake lock, battery, sign-in (ui/web/README.md) ----------
// What a browser lets a page do only after a tap, or a question to the user. An operation that takes time is a
// job: the app starts it (`web_call` 20 and up) and gets a number, asks for its state a frame at a time (op 21),
// or waits for a short one (`svc_wait`). One that needs a tap is started from the tap the app is handling: the
// app's loop reads a tap right after the browser event, and the browser's activation lasts a few seconds, so
// it is still valid then; `activated` says if it is not, instead of a dialog that never opens.
const jobs = new Map();
let nextJob = 1, manifestInfo = {};
const newJob = () => { jobs.set(nextJob, { state: 0, out: '', waiters: [] }); return nextJob++; };
const finish = (id, state, out = '') => { const j = jobs.get(id); if (j && !j.state) { j.state = state; j.out = String(out); j.waiters.forEach((f) => f()); } };
const svcWait = (id, ms) => new Promise((ok) => {
  const j = jobs.get(id);
  if (!j || j.state) return ok(j ? j.state : 2);
  j.waiters.push(() => ok(j.state));
  setTimeout(() => ok(j.state), ms);
});
// sound, video, recording and the camera are a file of their own, fetched when the app first asks for one of them
const mediaFile = new URL('media.js', document.currentScript.src).href;
let mediaLoad = null;
function loadMedia() {
  const id = newJob();
  mediaLoad ||= new Promise((ok, no) => {
    const el = document.createElement('script');
    el.onload = () => (window.suraesMedia ? ok() : no());
    el.onerror = no;
    el.src = mediaFile;
    document.head.append(el);
  });
  mediaLoad.then(() => finish(id, 1), () => { mediaLoad = null; finish(id, 2, 'media.js could not be fetched'); });
  return id;
}
const activated = () => !navigator.userActivation || navigator.userActivation.isActive;
const US = '\u001f';
const perm = {}; // Permissions API name -> 'granted' | 'prompt' | 'denied', kept because the app asks without waiting
for (const name of ['geolocation', 'camera', 'microphone']) {
  navigator.permissions?.query({ name }).then((s) => { perm[name] = s.state; s.onchange = () => { perm[name] = s.state; }; }, () => {});
}
let bat = null;
navigator.getBattery?.().then((b) => { bat = b; }, () => {});
// what the user picked, put in /tmp for the app to read; with `max` a picture becomes a JPEG at most that wide or tall
async function received(id, list, max) {
  const paths = [];
  for (const f of list) {
    let name = String(f.name).replace(/[\/\\:\u0000-\u001f]/g, '-').trim() || 'file', bytes;
    if (max) {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
      name = name.replace(/\.[^.]*$/, '') + '.jpg';
    } else bytes = new Uint8Array(await f.arrayBuffer());
    const dir = `/tmp/picked/${id}-${paths.length}`;
    dirs.add('/tmp/picked'); dirs.add(dir);
    put(`${dir}/${name}`, bytes);
    paths.push(`${dir}/${name}`);
  }
  return paths;
}
// the file chooser: `accept` as in <input accept>, `multiple`, `max` for a picture
function pick(accept, multiple, max) {
  const id = newJob();
  if (!activated()) { finish(id, 2, 'needs a tap'); return id; }
  const el = document.createElement('input');
  el.type = 'file'; el.accept = accept; el.multiple = multiple; el.style.display = 'none';
  document.body.appendChild(el);
  el.addEventListener('change', () => {
    if (el.files.length) received(id, [...el.files], max).then((p) => finish(id, 1, p.join('\n')), (e) => finish(id, 2, 'cannot read it: ' + e));
    else finish(id, 2, 'cancelled');
    setTimeout(() => el.remove(), 0);
  });
  el.addEventListener('cancel', () => { finish(id, 2, 'cancelled'); el.remove(); });
  el.click();
  return id;
}
// a file for the user to keep: the Save dialog where the browser has one, else a download
async function saveTo(id, name, type, bytes) {
  if (window.showSaveFilePicker && activated()) {
    try {
      const h = await showSaveFilePicker({ suggestedName: name });
      const w = await h.createWritable();
      await w.write(bytes); await w.close();
      return finish(id, 1, h.name);
    } catch (e) { if (e.name === 'AbortError') return finish(id, 2, 'cancelled'); }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  finish(id, 1, name);
}
const here = (id) => navigator.geolocation.getCurrentPosition((p) => { perm.geolocation = 'granted'; finish(id, 1, [p.coords.latitude, p.coords.longitude, p.coords.accuracy, Math.max(0, (Date.now() - p.timestamp) / 1000)].join(',')); },
  (e) => { if (e.code === 1) perm.geolocation = 'denied'; finish(id, 2, e.code === 1 ? 'denied' : 'unavailable'); }, { timeout: 20000, maximumAge: 0 });
// the status words of ui/src/permissions.sur: a browser's refusal is for good (only its site settings undo it)
const word = { granted: 'granted', prompt: 'ask', denied: 'blocked', default: 'ask' };
function status(kind) {
  if (kind === 'notifications') return typeof Notification === 'undefined' ? 'blocked' : word[Notification.permission];
  const name = { location: 'geolocation', camera: 'camera', microphone: 'microphone' }[kind];
  return name ? word[perm[name]] || 'ask' : 'granted'; // photos, media, contacts: the picker is the permission
}
function ask(kind) {
  const id = newJob(), done = () => finish(id, 1, status(kind));
  if (kind === 'notifications' && typeof Notification !== 'undefined') Promise.resolve(Notification.requestPermission()).then(done, done);
  else if (kind === 'location' && navigator.geolocation) navigator.geolocation.getCurrentPosition(() => { perm.geolocation = 'granted'; done(); }, (e) => { if (e.code === 1) perm.geolocation = 'denied'; done(); }, { timeout: 20000 });
  else if ((kind === 'camera' || kind === 'microphone') && navigator.mediaDevices) {
    navigator.mediaDevices.getUserMedia({ [kind === 'camera' ? 'video' : 'audio']: true }).then((m) => { m.getTracks().forEach((t) => t.stop()); perm[kind] = 'granted'; done(); }, () => { perm[kind] = 'denied'; done(); });
  } else done();
  return id;
}
const shown = new Map(); // tag -> Notification
function notify(title, body, link, tag) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    shown.get(tag)?.close();
    const n = new Notification(title, { body, tag });
    n.onclick = () => { window.focus(); if (link) push(11, 0, 0, 0, 0, 0, 0, link); n.close(); };
    n.onclose = () => { if (shown.get(tag) === n) shown.delete(tag); };
    shown.set(tag, n);
    return true;
  } catch (e) { return false; } // Chrome on Android shows notifications only through a service worker
}
let wake = null, wantAwake = false;
const holdAwake = () => navigator.wakeLock.request('screen').then((w) => { wake = w; w.addEventListener('release', () => { if (wake === w) wake = null; }); return true; }, () => false);
document.addEventListener('visibilitychange', () => { if (wantAwake && !wake && document.visibilityState === 'visible') holdAwake(); }); // the browser lets go of it when the page is hidden
function awake(on) {
  const id = newJob();
  if (!navigator.wakeLock) { finish(id, 2, 'unavailable'); return id; }
  wantAwake = on;
  if (on) holdAwake().then((ok) => finish(id, ok ? 1 : 2, ok ? '' : 'refused'));
  else { const w = wake; wake = null; Promise.resolve(w && w.release()).then(() => finish(id, 1), () => finish(id, 1)); }
  return id;
}
function orient(to) {
  const id = newJob(), o = screen.orientation;
  if (!o) { finish(id, 2, 'unavailable'); return id; }
  if (to === 'any') { try { o.unlock(); finish(id, 1); } catch (e) { finish(id, 2); } return id; }
  Promise.resolve().then(() => o.lock(to)).then(() => finish(id, 1), () => finish(id, 2, 'refused'));
  return id;
}
// signing in: the provider's page in a popup; it comes back to an address of this site (the callback), and
// that page tells this window through a BroadcastChannel (a popup may have lost its link to this window)
const bare = (u) => { const a = new URL(u, location.href); return a.origin + a.pathname.replace(/\/$/, ''); };
function session(url, callback) {
  const id = newJob();
  let cb;
  try { cb = new URL(callback); } catch (e) { finish(id, 2, 'the callback is not an address'); return id; }
  if (cb.origin !== location.origin) { finish(id, 2, 'a browser sign-in comes back to an address of this site, not ' + cb.origin); return id; }
  const w = window.open(url, 'suraes-auth', 'popup,width=520,height=720');
  if (!w) { finish(id, 2, 'the browser blocked the sign-in window (it opens only from a tap)'); return id; }
  localStorage.setItem('suraes:auth', JSON.stringify({ callback, opener: bare(location.href) }));
  const ch = new BroadcastChannel('suraes-auth');
  let timer;
  const end = (state, out) => { clearInterval(timer); ch.close(); localStorage.removeItem('suraes:auth'); try { w.close(); } catch (e) { /* gone */ } finish(id, state, out); };
  ch.onmessage = (e) => e.data && e.data.url && bare(e.data.url) === bare(callback) && end(1, e.data.url);
  timer = setInterval(() => { if (w.closed) end(2, 'cancelled'); }, 300);
  return id;
}
// this window is the popup the provider sent back: tell the app's window and close
function authReturn() {
  let p;
  try { p = JSON.parse(localStorage.getItem('suraes:auth') || 'null'); } catch (e) { return false; }
  if (!p || bare(location.href) !== bare(p.callback) || (bare(location.href) === p.opener && window.name !== 'suraes-auth')) return false;
  const ch = new BroadcastChannel('suraes-auth');
  ch.postMessage({ url: location.href });
  ch.close();
  document.body.textContent = 'You can close this window.';
  window.close();
  return true;
}
function browserName() {
  const b = navigator.userAgentData?.brands?.find((x) => !/Not.?A.?Brand|Chromium/i.test(x.brand));
  if (b) return `${b.brand} ${b.version}`;
  const m = /(Edg|Firefox|Version|Chrome)\/(\d+)/.exec(navigator.userAgent);
  return m ? `${{ Edg: 'Edge', Version: 'Safari' }[m[1]] || m[1]} ${m[2]}` : 'browser';
}
function osName() {
  const ua = navigator.userAgent, id = (navigator.userAgentData?.platform || '') + ua;
  if (/iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return 'iOS';
  return /Android/.test(id) ? 'Android' : /Win/.test(id) ? 'Windows' : /Mac/.test(id) ? 'macOS' : /CrOS/.test(id) ? 'ChromeOS' : /Linux/.test(id) ? 'Linux' : '';
}
// `web_call` ops 20 and up (undefined: not here)
function services(op, s, a, p, n) {
  switch (op) {
    case 20: return String(pick(a[0], a[1] === '1', +a[2] || 0));
    case 21: { const j = jobs.get(+s); if (!j) return `2${US}gone`; if (j.state) jobs.delete(+s); return j.state + US + j.out; }
    case 22: { const h = enc.encode(a[0] + US + a[1] + US).length, id = newJob(); saveTo(id, a[0], a[1], u8().slice((p >>> 0) + h, (p >>> 0) + n)); return String(id); }
    case 23: { const id = newJob(); if (navigator.geolocation) here(id); else finish(id, 2, 'unavailable'); return String(id); }
    case 24: return status(s);
    case 25: return String(ask(s));
    case 26: return notify(a[0], a[1], a[2], a[3]) ? '1' : undefined;
    case 27: for (const [t, x] of [...shown]) if (!s || t === s) x.close(); return '';
    case 28: if (!navigator.setAppBadge) return undefined; (+s > 0 ? navigator.setAppBadge(+s) : navigator.clearAppBadge()).catch(() => {}); return '';
    case 29: return String(awake(s === '1'));
    case 30: return bat ? `${bat.level}${US}${bat.charging ? 1 : 0}` : undefined;
    case 31: return String({ none: 1, wifi: 2, cellular: 3, ethernet: 4 }[navigator.connection?.type] || 5);
    case 32: return [browserName(), osName(), manifestInfo.version || '', manifestInfo.build || ''].join(US);
    case 33: return String(orient(s));
    case 34: return String(session(a[0], a[1]));
    case 35: return new URLSearchParams(location.search).get('link') || ''; // the link the page was opened with
    case 36: return String(loadMedia());
    case 37: {
      if (!window.suraesDev) return undefined;
      const was = sessionStorage.getItem(KEPT) || '';
      sessionStorage.removeItem(KEPT);
      return enc.encode(was).length > half ? '' : was;
    }
    case 39: if (window.suraesDev) fetch('pressed', { method: 'POST', body: s }).catch(() => {}); return '';
    case 38: try { sessionStorage.setItem(KEPT, s); } catch (e) { console.warn('suraes: too much to keep: ' + e); } keptNow?.(); return '';
    default: return undefined;
  }
}

// ---------- WASI: the part the runtime uses ----------
const ERR = { acces: 2, badf: 8, exist: 20, inval: 28, noent: 44, notdir: 54, notsup: NOTSUP };
class Exit extends Error { constructor(code) { super(`exit ${code}`); this.code = code; } }
function wasi(args, env) {
  const strings = (list, ptrs, b) => { let p = b; list.forEach((s, i) => { dv().setUint32((ptrs + 4 * i) >>> 0, p, true); const e = enc.encode(s + '\0'); u8().set(e, p >>> 0); p += e.length; }); return 0; };
  const sizes = (list, c, s) => { dv().setUint32(c >>> 0, list.length, true); dv().setUint32(s >>> 0, list.reduce((n, x) => n + enc.encode(x).length + 1, 0), true); return 0; };
  const stat = (p) => dirs.has(p) ? { dir: true, size: 0 } : files.has(p) ? { dir: false, size: files.get(p).length } : null;
  const lineBuf = ['', ''];
  return {
    args_sizes_get: (c, s) => sizes(args, c, s), args_get: (p, b) => strings(args, p, b),
    environ_sizes_get: (c, s) => sizes(env, c, s), environ_get: (p, b) => strings(env, p, b),
    proc_exit: (code) => { const e = new Exit(code); endAll(e); throw e; },
    clock_time_get: (id, _p, out) => { dv().setBigUint64(out >>> 0, BigInt(Math.round((id === 0 ? Date.now() : performance.now()) * 1e6)), true); return 0; },
    random_get: (p, n) => { crypto.getRandomValues(u8().subarray(p >>> 0, (p >>> 0) + n)); return 0; },
    fd_write: (fd, iovs, n, written) => {
      let total = 0;
      for (let i = 0; i < n; i++) {
        const p = dv().getUint32((iovs + 8 * i) >>> 0, true), len = dv().getUint32((iovs + 8 * i + 4) >>> 0, true);
        const bytes = u8().slice(p >>> 0, (p >>> 0) + len);
        if (fd === 1 || fd === 2) {
          lineBuf[fd - 1] += dec.decode(bytes, { stream: true });
          const lines = lineBuf[fd - 1].split('\n');
          lineBuf[fd - 1] = lines.pop();
          lines.forEach((l) => (fd === 1 ? console.log : console.error)(l));
        } else {
          const f = fds.get(fd);
          if (!f || f.dir) return ERR.badf;
          let a = files.get(f.path) ?? new Uint8Array();
          if (f.pos + len > a.length) files.set(f.path, a = grown(a, f.pos + len));
          a.set(bytes, f.pos); touch(f.path, f.pos, f.pos + len); f.pos += len;
        }
        total += len;
      }
      dv().setUint32(written >>> 0, total, true);
      return 0;
    },
    fd_read: (fd, iovs, n, nread) => {
      const f = fds.get(fd);
      let total = 0;
      for (let i = 0; i < n && f && !f.dir; i++) {
        const p = dv().getUint32((iovs + 8 * i) >>> 0, true), len = dv().getUint32((iovs + 8 * i + 4) >>> 0, true);
        const chunk = (files.get(f.path) ?? new Uint8Array()).subarray(f.pos, f.pos + len);
        u8().set(chunk, p >>> 0); f.pos += chunk.length; total += chunk.length;
        if (chunk.length < len) break;
      }
      dv().setUint32(nread >>> 0, total, true);
      return fd === 0 || (f && !f.dir) ? 0 : ERR.badf;
    },
    fd_close: (fd) => (fds.delete(fd) ? 0 : ERR.badf),
    fd_sync: (fd) => (fds.has(fd) ? 0 : ERR.badf), // start() makes it wait for the flush
    fd_seek: (fd, off, whence, out) => {
      const f = fds.get(fd);
      if (!f || f.dir) return ERR.badf;
      const at = (whence === 0 ? 0 : whence === 1 ? f.pos : (files.get(f.path) ?? []).length) + Number(off);
      if (at < 0) return ERR.inval;
      f.pos = at; dv().setBigUint64(out >>> 0, BigInt(at), true);
      return 0;
    },
    fd_filestat_set_size: (fd, size) => {
      const f = fds.get(fd);
      if (!f || f.dir) return ERR.badf;
      const next = new Uint8Array(Number(size));
      next.set((files.get(f.path) ?? new Uint8Array()).subarray(0, next.length));
      files.set(f.path, next); touch(f.path);
      return 0;
    },
    path_open: (dirfd, _fl, p, n, oflags, _r, _i, fdflags, out) => {
      const at = path(dirfd, p, n);
      if (!at) return ERR.badf;
      const st = stat(at);
      if (st && oflags & 1 && oflags & 4) return ERR.exist;
      if (!st && !(oflags & 1)) return ERR.noent;
      if (oflags & 2 && st && !st.dir) return ERR.notdir;
      if (!st) { if (!dirs.has(parent(at))) return ERR.noent; put(at, new Uint8Array()); touch(at); }
      else if (oflags & 8 && !st.dir) { files.set(at, new Uint8Array()); touch(at); }
      const fd = nextFd++;
      fds.set(fd, { path: at, dir: dirs.has(at), pos: fdflags & 1 ? files.get(at)?.length ?? 0 : 0 });
      dv().setUint32(out >>> 0, fd, true);
      return 0;
    },
    path_create_directory: (dirfd, p, n) => {
      const at = path(dirfd, p, n);
      if (!at) return ERR.badf;
      if (stat(at)) return ERR.exist;
      if (!dirs.has(parent(at))) return ERR.noent;
      dirs.add(at); touch(at);
      return 0;
    },
    path_unlink_file: (dirfd, p, n) => { const at = path(dirfd, p, n); if (!at || !files.delete(at)) return ERR.noent; touch(at); return 0; },
    path_rename: (dirfd, p, n, to, q, m) => {
      const a = path(dirfd, p, n), b = path(to, q, m);
      if (!a || !b || !files.has(a)) return ERR.noent;
      put(b, files.get(a)); files.delete(a); touch(a); touch(b);
      return 0;
    },
    path_filestat_get: (dirfd, _f, p, n, out) => {
      const at = path(dirfd, p, n), st = at && stat(at);
      if (!st) return ERR.noent;
      u8().fill(0, out >>> 0, (out >>> 0) + 64);
      dv().setUint8((out + 16) >>> 0, st.dir ? 3 : 4); dv().setBigUint64((out + 32) >>> 0, BigInt(st.size), true);
      return 0;
    },
    fd_readdir: (fd, b, len, cookie, used) => {
      const f = fds.get(fd);
      if (!f || !f.dir) return ERR.badf;
      const prefix = f.path === '/' ? '/' : f.path + '/';
      const names = [...new Set([...files.keys(), ...dirs].filter((q) => q !== f.path && q.startsWith(prefix)).map((q) => q.slice(prefix.length).split('/')[0]))].sort();
      let at = 0;
      for (let i = Number(cookie); i < names.length && at < len; i++) {
        const name = enc.encode(names[i]), entry = new Uint8Array(24 + name.length), v = new DataView(entry.buffer);
        v.setBigUint64(0, BigInt(i + 1), true); v.setUint32(16, name.length, true);
        v.setUint8(20, dirs.has(prefix + names[i]) ? 3 : 4); entry.set(name, 24);
        const k = Math.min(entry.length, len - at);
        u8().set(entry.subarray(0, k), (b + at) >>> 0); at += k;
      }
      dv().setUint32(used >>> 0, at, true);
      return 0;
    },
  };
}

// ---------- float text: C's %e and %f, exactly rounded ----------
function formatFloat(mode, prec, v) {
  if (Number.isNaN(v)) return 'nan';
  if (!Number.isFinite(v)) return v < 0 ? '-inf' : 'inf';
  const bits = new DataView(new ArrayBuffer(8)); bits.setFloat64(0, v);
  const raw = bits.getBigUint64(0), neg = raw >> 63n === 1n, ex = Number((raw >> 52n) & 0x7ffn);
  let m = raw & ((1n << 52n) - 1n), e2 = -1074;
  if (ex) { m |= 1n << 52n; e2 = ex - 1075; }
  const digits = e2 >= 0 ? m << BigInt(e2) : m * 5n ** BigInt(-e2), scale = e2 >= 0 ? 0 : -e2;
  const sign = neg ? '-' : '';
  const round = (q, drop) => { if (drop <= 0) return q * 10n ** BigInt(-drop); const p = 10n ** BigInt(drop); let r = q / p; const rest = q % p; if (rest > p / 2n || (rest === p / 2n && r % 2n === 1n)) r += 1n; return r; };
  if (mode === 1) {
    const q = round(digits, scale - prec).toString().padStart(prec + 1, '0');
    return prec > 0 ? `${sign}${q.slice(0, q.length - prec)}.${q.slice(q.length - prec)}` : sign + q;
  }
  if (digits === 0n) return `${sign}${prec > 0 ? '0.' + '0'.repeat(prec) : '0'}e+00`;
  const s = digits.toString();
  let exp10 = s.length - 1 - scale;
  let q = round(digits, s.length - (prec + 1)).toString();
  if (q.length > prec + 1) { q = q.slice(0, prec + 1); exp10 += 1; }
  return `${sign}${prec > 0 ? q[0] + '.' + q.slice(1) : q}e${exp10 < 0 ? '-' : '+'}${String(Math.abs(exp10)).padStart(2, '0')}`;
}

// ---------- start ----------
function fail(message) {
  const pre = document.createElement('pre');
  pre.style.cssText = 'position:fixed;inset:0;margin:0;padding:16px;background:#fff;color:#111;font:14px monospace;white-space:pre-wrap;z-index:9';
  pre.textContent = message;
  document.body.appendChild(pre);
}
async function start() {
  // a browser without JavaScript Promise Integration cannot run the app's loop: say so
  if (!WebAssembly.Suspending || !WebAssembly.promising) {
    return fail('This browser cannot run this app: it needs WebAssembly JavaScript Promise Integration (Chrome and Edge 137, Firefox 153, Safari 27, or later).');
  }
  const manifest = await fetch('files.json').then((r) => (r.ok ? r.json() : {}), () => ({}));
  Object.assign(lazy, manifest.lazy);
  manifestInfo = manifest;
  const kind = location.pathname.replace(/[^/]*$/, '');
  lockScope = `${manifest.app ?? ''}@${kind}`;
  const restoring = restore(`suraes:${manifest.app ?? ''}@${kind}`);
  const loading = Object.entries(manifest.files ?? manifest).filter(([k]) => k !== 'lazy').map(async ([path, url]) => put(path, new Uint8Array(await (await fetch(url)).arrayBuffer())));
  const bytes = fetch('app.wasm').then((r) => r.arrayBuffer());
  const module = await WebAssembly.compile(await bytes);
  await Promise.all([...loading, restoring]);
  ['/home', '/home/.local', '/home/.local/share', '/home/.cache', '/tmp'].forEach((d) => dirs.add(d));
  const env = ['HOME=/home', 'TMPDIR=/tmp', `LANG=${navigator.language || 'en'}`];
  const w = wasi(['app'], env);
  // a file of `lazy` is fetched the first time the app asks for it (the call waits)
  for (const name of ['path_open', 'path_filestat_get']) {
    const inner = w[name];
    w[name] = new WebAssembly.Suspending(async (dirfd, flags, p, n, ...rest) => {
      const at = path(dirfd, p, n);
      if (at in lazy && !files.has(at)) {
        const r = await fetch(lazy[at]).catch(() => null);
        if (r && r.ok) put(at, new Uint8Array(await r.arrayBuffer()));
      }
      return inner(dirfd, flags, p, n, ...rest);
    });
  }
  // fsync waits until what was written is in the database, and says if it could not be
  const syncing = w.fd_sync;
  w.fd_sync = new WebAssembly.Suspending(async (fd) => {
    const f = fds.get(fd);
    if (!f || !kept(f.path)) return syncing(fd);
    await save();
    return db && !failed ? 0 : ERR.notsup;
  });
  const math = { fmod: (a, b) => a % b, ln: Math.log, round: (x) => (x < 0 ? -Math.round(-x) : Math.round(x)), fmin: Math.min, fmax: Math.max };
  const host = {
    fmt_f64: (mode, prec, v, b, cap) => { const e = enc.encode(formatFloat(mode, prec, v)); if (cap > 0) { const k = Math.min(e.length, cap - 1); u8().set(e.subarray(0, k), b >>> 0); u8()[b + k] = 0; } return e.length; },
    parse_f64: (p, n) => { const s = text(p, n).trim(); const m = /^([+-]?)(inf|infinity|nan)$/i.exec(s); if (m) return m[2].toLowerCase() === 'nan' ? NaN : m[1] === '-' ? -Infinity : Infinity; const v = Number(s); return Number.isNaN(v) ? parseFloat(s) : v; },
    web_init: (p, n) => { buf = p; half = n >> 1; ready = true; },
    web_wait: new WebAssembly.Suspending(wait),
    web_lock_try: new WebAssembly.Suspending(async (p, n) => lockTry(text(p, n))),
    web_lock_release: (p, n) => lockRelease(text(p, n)),
    // started once the caller waits (V8 keeps a piece of stack for each one started inside a call)
    task_start: new WebAssembly.Suspending(async (s) => {
      if (s === 0) return 1;
      await null;
      if (ended) return new Promise(() => {});
      runTask(BigInt(s >>> 0)).catch((e) => endAll(e));
      return 1;
    }),
    task_wait: new WebAssembly.Suspending(taskWait),
    task_wake: (s) => taskWaits.get(s >>> 0)?.(),
    debug_say: new WebAssembly.Suspending(dbgSay),
    debug_take: dbgTake,
    http_start: (m, ml, u, ul, hs, hl, b, bl, ms, flags) => httpStart(text(m, ml), text(u, ul), text(hs, hl), u8().slice(b >>> 0, (b >>> 0) + bl), ms, flags),
    http_status: (h) => { const r = reqs.get(h); return r ? (r.head ? r.head.status : r.err ? -1 : 0) : -1; },
    http_headers: (h, p, cap) => give(reqs.get(h)?.head?.lines ?? '', p, cap),
    http_chunk: (h, p, cap) => {
      const r = reqs.get(h);
      if (!r) return -1;
      if (r.q.length) { const c = r.q[0], n = Math.min(c.length, cap); u8().set(c.subarray(0, n), p >>> 0); n < c.length ? r.q[0] = c.subarray(n) : r.q.shift(); return n; }
      return r.err ? -1 : r.done ? 0 : -2;
    },
    ws_open: (u, ul, p, pl) => wsOpen(text(u, ul), pl ? text(p, pl).split(',') : []),
    ws_state: (h) => socks.get(h)?.state ?? -1,
    ws_send: (h, kind, p, n) => { const r = socks.get(h); if (!r || r.state !== 1) return -1; r.ws.send(kind ? u8().slice(p >>> 0, (p >>> 0) + n) : text(p, n)); return 0; },
    ws_recv: (h, p, cap, meta) => {
      const r = socks.get(h);
      if (!r) return -1;
      if (!r.q.length) return r.state === 1 || r.state === 0 ? -2 : -1;
      const [kind, b] = r.q[0];
      if (b.length > cap) return b.length;
      r.q.shift(); u8().set(b, p >>> 0); dv().setUint32(meta >>> 0, kind, true);
      return b.length;
    },
    // ends at the next news of the socket, or after `ms` milliseconds (below 0: no limit)
    ws_wait: new WebAssembly.Suspending((h, ms) => new Promise((ok) => {
      const r = socks.get(h);
      if (!r || ended) return r ? undefined : ok();
      let timer;
      const go = () => { clearTimeout(timer); const k = r.waiters.indexOf(go); if (k >= 0) r.waiters.splice(k, 1); if (!ended) ok(); };
      r.waiters.push(go);
      if (ms >= 0) timer = setTimeout(go, Math.min(ms, 2 ** 31 - 1));
    })),
    ws_close: (h, code, p, n) => { const r = socks.get(h); if (r && r.state < 2) { try { r.ws.close(code, text(p, n)); } catch (e) { r.err = String(e); } } },
    ws_code: (h) => socks.get(h)?.code ?? 0,
    ws_info: (h, what, p, cap) => { const r = socks.get(h); return give(!r ? '' : what === 0 ? r.sub : what === 1 ? r.reason : r.err, p, cap); },
    ws_buffered: (h) => socks.get(h)?.ws.bufferedAmount ?? 0,
    ws_release: (h) => { const r = socks.get(h); if (r) { try { r.ws.close(); } catch (e) { /* closed */ } socks.delete(h); } },
    http_wait: new WebAssembly.Suspending((h) => new Promise((ok) => { const r = reqs.get(h); r ? r.waiters.push(ok) : ok(); })),
    http_close: (h) => { const r = reqs.get(h); if (r) { clearTimeout(r.timer); r.ctl.abort(); reqs.delete(h); } },
    http_error: (h, p, cap) => give(reqs.get(h)?.err || NETWORK, p, cap),
    svc_wait: new WebAssembly.Suspending(svcWait),
    web_present: present,
    web_call: call,
  };
  const imports = { wasi_snapshot_preview1: {}, env: {} };
  for (const i of WebAssembly.Module.imports(module)) {
    const f = i.module === 'env' ? host[i.name] ?? math[i.name] ?? Math[i.name] : w[i.name];
    imports[i.module][i.name] = f ?? (() => { throw new Error(`the page does not provide ${i.module}.${i.name}`); });
  }
  const instance = await WebAssembly.instantiate(module, imports);
  mem = instance.exports.memory;
  theme();
  life();
  try {
    if (instance.exports.sr_wasm_task_run) runTask = WebAssembly.promising(instance.exports.sr_wasm_task_run);
    await Promise.race([WebAssembly.promising(instance.exports._start)(), failedTasks]);
  } catch (e) {
    // what the program wrote before it stopped
    try { instance.exports.sr_wasm_flush?.(); } catch (x) { /* it stopped while it wrote */ }
    if (!(e instanceof Exit && e.code === 0)) fail(`The app stopped: ${e instanceof Exit ? 'exit ' + e.code : e.stack || e}`);
  }
}
authReturn() || start().catch((e) => fail(`The app did not start: ${e.stack || e}`));
