// The playground's worker: compiles and runs one program per message, so that
// a long-running program never blocks the page. The page stops a program by
// terminating the worker.
//
// Messages in:  { source, screen }, or { source, check: true } to check it only (the chat
//               checks the programs of its answers: suraes check, no run);
//               { event } for a program with a screen: a line for its input
// Messages out: { type: 'status', text }, { type: 'stdout' | 'stderr', text },
//               { type: 'compiled', compileMs }, { type: 'frame', json },
//               { type: 'done', code, compileMs, runMs, screen }, { type: 'error', text }

import { canWait, check, compile, run, runScreen, usesUi } from './playground.mjs';

let compiler = null;
let kit = null;
let screen = null; // the program with a screen that runs: its events, and who waits for one

function post(msg) {
  self.postMessage(msg);
}

function stream(type) {
  const dec = new TextDecoder();
  return (bytes) => post({ type, text: dec.decode(bytes, { stream: true }) });
}

/** As `stream`, until the program `me` is closed: what it says at its end is not shown. */
function unless(me, type) {
  const out = stream(type);
  return (bytes) => { if (!me.closed) out(bytes); };
}

async function load(file) {
  const res = await fetch(file);
  if (!res.ok) throw new Error(`could not load ${file} (HTTP ${res.status})`);
  return res;
}

/** The files in `files/`, which the examples read. */
const FILES = ['config.txt', 'features.npy'];

/** Those of `FILES` that a program names in a text, by name. */
async function filesOf(source) {
  const named = FILES.filter((name) => source.includes(`"${name}"`));
  return Object.fromEntries(await Promise.all(named.map(async (name) =>
    [name, new Uint8Array(await (await load(`files/${name}`)).arrayBuffer())])));
}

/** Ends the program with a screen, if one runs. */
async function close() {
  if (!screen) return;
  const old = screen;
  screen = null;
  old.closed = true;
  old.wake?.();
  await old.done;
}

self.onmessage = async (e) => {
  if (e.data.event !== undefined) {
    screen?.events.push(e.data.event);
    screen?.wake?.();
    return;
  }
  try {
    if (!compiler) {
      post({ type: 'status', text: 'Loading the compiler…' });
      compiler = await WebAssembly.compile(await (await load('suraes.wasm')).arrayBuffer());
    }
    if (e.data.check) {
      const t0 = performance.now();
      if (usesUi(e.data.source)) kit ??= await (await load('ui.json')).json();
      const ok = await check(compiler, e.data.source, stream('stderr'), usesUi(e.data.source) ? kit : null);
      post({ type: 'done', code: ok ? 0 : 1, compileMs: performance.now() - t0, runMs: null });
      return;
    }
    const ui = usesUi(e.data.source);
    if (ui) kit ??= await (await load('ui.json')).json();
    post({ type: 'status', text: 'Compiling…' });
    const t0 = performance.now();
    const program = await compile(compiler, e.data.source, stream('stderr'), ui ? kit : null);
    const compileMs = performance.now() - t0;
    if (!program) {
      post({ type: 'done', code: 1, compileMs, runMs: null, screen: ui });
      return;
    }
    await close();
    post({ type: 'compiled', compileMs });
    const files = ui ? {} : await filesOf(e.data.source);
    const t1 = performance.now();
    if (!ui) {
      const code = await run(program, stream('stdout'), stream('stderr'), files);
      post({ type: 'done', code, compileMs, runMs: performance.now() - t1 });
      return;
    }
    if (!canWait) {
      throw new Error('This browser cannot draw a screen yet: it lacks JavaScript Promise Integration (in Chrome and Edge 137, Firefox 153, Safari 27, or later). Programs that print text run here.');
    }
    const me = { events: [], wake: null, closed: false };
    screen = me;
    const next = async () => {
      while (!me.closed && !me.events.length) await new Promise((ok) => { me.wake = ok; });
      return me.closed ? null : me.events.shift();
    };
    me.done = runScreen(program, { stdout: unless(me, 'stdout'), stderr: unless(me, 'stderr'), frame: (json) => { if (!me.closed) post({ type: 'frame', json }); }, next, screen: e.data.screen });
    me.done.then((code) => { if (!me.closed) { screen = null; post({ type: 'done', code, compileMs, runMs: performance.now() - t1, screen: true }); } });
  } catch (err) {
    post({ type: 'error', text: err instanceof Error ? err.message : String(err) });
  }
};
